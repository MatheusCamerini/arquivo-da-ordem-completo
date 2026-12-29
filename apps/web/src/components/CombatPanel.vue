<script setup lang="ts">
import { parseAttackTest } from '@ordem/rules';
import { ServerEvents, type CharacterSummaryDto, type CombatDto, type CombatEntryDto } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { api } from '../api';
import { getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ campaignId: string; master: boolean }>();
const { busy, error, run } = useAction();
const combat = ref<CombatDto | null>(null);
const sheets = ref<CharacterSummaryDto[]>([]);
const chosen = ref<string[]>([]);
const url = `/campaigns/${props.campaignId}/combat`;
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const data = await api<{ combat: CombatDto | null }>('GET', url);
    const all = props.master ? await api<CharacterSummaryDto[]>('GET', `/campaigns/${props.campaignId}/characters`) : [];
    if (request !== latest) return;
    combat.value = data.combat;
    sheets.value = all;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar a iniciativa';
  }
}
const socket = getSocket();
const onChange = (e: { campaignId: string }) => e.campaignId === props.campaignId && void refresh();
const events = [ServerEvents.combatChanged, ServerEvents.characterChanged];
onMounted(() => {
  for (const e of events) socket.on(e, onChange);
  socket.on('connect', refresh);
  void refresh();
});
onUnmounted(() => {
  for (const e of events) socket.off(e, onChange);
  socket.off('connect', refresh);
});

const act = (method: string, path: string, body?: object) =>
  run(async () => {
    await api(method, `${url}${path}`, body);
    await refresh();
  });
const outside = computed(() => sheets.value.filter((c) => !combat.value?.entries.some((e) => e.characterId === c.id)));
const add = () => act('POST', '', { characterIds: chosen.value }).then(() => (chosen.value = []));
const waiting = computed(() => combat.value?.entries.some((e) => e.total === null));
const current = computed(() => combat.value?.entries.find((e) => e.current));
const patch = (e: CombatEntryDto, body: object) => act('PATCH', `/entries/${e.id}`, body);
const setTotal = (e: CombatEntryDto, event: Event) => {
  const text = (event.target as HTMLInputElement).value;
  void patch(e, { total: text === '' ? null : Math.round(Number(text)) });
};
const setTest = (e: CombatEntryDto, event: Event) => {
  const text = (event.target as HTMLInputElement).value.trim();
  if (!parseAttackTest(text)) return void (error.value = 'Escreva o teste como 2d20+5.');
  void patch(e, { test: text });
};
const end = () => confirm('Encerrar o combate?') && act('DELETE', '');
const kindOf = (id?: string) => sheets.value.find((c) => c.id === id)?.kind;
</script>

<template>
  <section v-if="master || combat" class="panel block combat">
    <h2>Iniciativa</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-if="combat">
      <p role="status">
        <strong>Rodada {{ combat.round }}</strong>
        <template v-if="current">: vez de {{ current.name }}</template>
        <span v-else class="muted">: {{ waiting ? 'aguardando os testes' : 'combate pronto para começar' }}</span>
      </p>
      <ol class="list">
        <li v-for="e in combat.entries" :key="e.id" :class="{ current: e.current }">
          <span class="who">
            <img v-if="e.portrait" class="avatar" :src="e.portrait" alt="" referrerpolicy="no-referrer" />
            <span>
              <strong>{{ e.name }}</strong>
              <small v-if="e.surprised || e.conditions?.length" class="muted"><br />{{ [e.surprised && 'Surpreendido', ...(e.conditions ?? [])].filter(Boolean).join(', ') }}</small>
            </span>
          </span>
          <span class="row wrap">
            <template v-if="master">
              <label class="total">Iniciativa<input type="number" :value="e.total ?? ''" :aria-label="`Iniciativa de ${e.name}`" @change="setTotal(e, $event)" /></label>
              <label v-if="kindOf(e.characterId) === 'THREAT' && e.total === null" class="total">Teste<input :value="e.test" maxlength="30" :aria-label="`Teste de ${e.name}`" @change="setTest(e, $event)" /></label>
              <label class="check"><input type="checkbox" :checked="e.surprised" @change="patch(e, { surprised: !e.surprised })" />Surpreendido</label>
              <label class="check"><input type="checkbox" :checked="e.enemy" @change="patch(e, { enemy: !e.enemy })" />Inimigo</label>
              <label class="check"><input type="checkbox" :checked="!e.hidden" @change="patch(e, { hidden: !e.hidden })" />Jogadores veem</label>
              <button type="button" class="link" :aria-label="`Tirar ${e.name} do combate`" @click="act('DELETE', `/entries/${e.id}`)">Tirar</button>
            </template>
            <template v-else>
              <button v-if="e.mine && e.total === null" type="button" :disabled="busy" @click="act('POST', '/roll', { entryId: e.id })">Rolar minha iniciativa</button>
              <span v-else>{{ e.total ?? '—' }}</span>
              <button v-if="e.mine && e.current" type="button" class="ghost" :disabled="busy" @click="act('POST', '/next')">Encerrar meu turno</button>
            </template>
          </span>
        </li>
      </ol>
      <div v-if="master" class="row wrap">
        <button type="button" :disabled="busy || !waiting" @click="act('POST', '/roll', {})">Rolar os que faltam</button>
        <button type="button" :disabled="busy" @click="act('POST', '/next')">{{ current ? 'Próximo turno' : 'Começar' }}</button>
        <button type="button" class="ghost" @click="end">Encerrar combate</button>
      </div>
    </template>
    <details v-if="master && outside.length" class="joiners">
      <summary>{{ combat ? 'Adicionar ao combate' : 'Começar um combate' }}</summary>
      <div class="picks">
        <label v-for="c in outside" :key="c.id" class="check"><input v-model="chosen" type="checkbox" :value="c.id" />{{ c.name }}</label>
      </div>
      <button type="button" :disabled="busy || !chosen.length" @click="add">{{ combat ? 'Adicionar' : 'Começar com os marcados' }}</button>
    </details>
  </section>
</template>
