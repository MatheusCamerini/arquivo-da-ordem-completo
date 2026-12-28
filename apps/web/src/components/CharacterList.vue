<script setup lang="ts">
import { ServerEvents, type CampaignDto, type CharacterKind, type CharacterSummaryDto } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ campaign: CampaignDto }>();
const router = useRouter();
const characters = ref<CharacterSummaryDto[] | null>(null);
const { busy, error, run } = useAction();
const master = computed(() => props.campaign.role === 'MASTER');
const players = computed(() => props.campaign.members.filter((m) => m.role === 'PLAYER'));
const name = ref('');
const kind = ref<CharacterKind>('PC');
const ownerId = ref('');
const kinds = { PC: 'Personagem', NPC: 'NPC', THREAT: 'Ameaça' };
let latest = 0;

const load = () =>
  run(async () => {
    const request = ++latest;
    const list = await api<CharacterSummaryDto[]>('GET', `/campaigns/${props.campaign.id}/characters`);
    if (request === latest) characters.value = list;
  });
/** Recarrega mesmo que outra ação esteja em andamento. */
async function refresh() {
  const request = ++latest;
  try {
    const list = await api<CharacterSummaryDto[]>('GET', `/campaigns/${props.campaign.id}/characters`);
    if (request === latest) characters.value = list;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar as fichas';
  }
}
const socket = getSocket();
const onChange = (e: { campaignId: string }) => e.campaignId === props.campaign.id && void refresh();
onMounted(() => {
  socket.on(ServerEvents.characterChanged, onChange);
  socket.on('connect', refresh);
  void load();
});
onUnmounted(() => {
  socket.off(ServerEvents.characterChanged, onChange);
  socket.off('connect', refresh);
});

const create = () =>
  run(async () => {
    const { id } = await api<{ id: string }>('POST', `/campaigns/${props.campaign.id}/characters`, {
      name: name.value,
      kind: kind.value,
      ownerId: ownerId.value || null,
    });
    await router.push(`/campanhas/${props.campaign.id}/fichas/${id}`);
  });
/** Cria uma ficha nova a partir do JSON exportado; nenhuma ficha existente é alterada. */
async function importFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  await run(async () => {
    let data: unknown;
    try {
      if (file.size > 380_000) throw new Error();
      data = JSON.parse(await file.text());
    } catch {
      throw new Error('Este arquivo não é uma cópia em JSON de uma ficha.');
    }
    const { id } = await api<{ id: string }>('POST', `/campaigns/${props.campaign.id}/characters/import`, data);
    await router.push(`/campanhas/${props.campaign.id}/fichas/${id}`);
  });
}
const ownerName = (id?: string | null) => props.campaign.members.find((m) => m.userId === id)?.name;
</script>

<template>
  <section class="panel block">
    <h2>Fichas</h2>
    <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="refresh">Recarregar</button></p>
    <p v-if="!characters" class="muted">Carregando…</p>
    <p v-else-if="!characters.length" class="muted">Nenhuma ficha ainda.</p>
    <ul v-else class="list">
      <li v-for="c in characters" :key="c.id">
        <RouterLink class="who" :to="`/campanhas/${campaign.id}/fichas/${c.id}`">
          <img v-if="c.portrait" class="avatar" :src="c.portrait" alt="" referrerpolicy="no-referrer" />{{ c.name }}
        </RouterLink>
        <span v-if="c.vitals && !c.vitals.pv.max" class="muted">sem classe definida</span>
        <span v-else-if="c.vitals" class="muted">
          PV {{ c.vitals.pv.current }}/{{ c.vitals.pv.max }}
          <template v-if="c.kind !== 'THREAT'">
            · PE {{ c.vitals.pe.current }}/{{ c.vitals.pe.max }} · SAN {{ c.vitals.san.current }}/{{ c.vitals.san.max }}
          </template>
        </span>
        <span class="tag">
          {{ kinds[c.kind] }}<template v-if="master && ownerName(c.ownerId)"> · {{ ownerName(c.ownerId) }}</template>
          <template v-if="master && c.revealed"> · revelado</template>
        </span>
      </li>
    </ul>
    <form class="row between" @submit.prevent="create">
      <label class="grow">Nome do personagem<input v-model="name" required maxlength="80" /></label>
      <label v-if="master">Tipo
        <select v-model="kind">
          <option value="PC">Personagem de jogador</option>
          <option value="NPC">NPC (ficha completa)</option>
          <option value="THREAT">Ameaça (ficha simples)</option>
        </select>
      </label>
      <label v-if="master && kind === 'PC'">Jogador
        <select v-model="ownerId">
          <option value="">Ninguém</option>
          <option v-for="p in players" :key="p.userId" :value="p.userId">{{ p.name }}</option>
        </select>
      </label>
      <button :disabled="busy">Criar ficha</button>
    </form>
    <label class="import">Importar ficha (cópia em JSON)
      <input type="file" accept=".json,application/json" :disabled="busy" @change="importFile" />
      <span class="muted">{{ master ? 'Cria uma ficha nova, sem dono.' : 'Cria uma ficha nova sua. Bônus dados pelo mestre não vêm junto.' }}</span>
    </label>
  </section>
</template>
