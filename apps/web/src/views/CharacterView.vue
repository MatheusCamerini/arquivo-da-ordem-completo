<script setup lang="ts">
import { ATTRIBUTES, compute, conform, mandatorySkills, REST_CONDITIONS } from '@ordem/rules';
import { ServerEvents, type CampaignDto, type CharacterDto, type SheetData } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { api, ApiError } from '../api';
import AbilityDescriptions from '../components/AbilityDescriptions.vue';
import Portrait from '../components/Portrait.vue';
import ManualAttacks from '../components/ManualAttacks.vue';
import DiceTab from '../components/DiceTab.vue';
import SheetAbilities from '../components/SheetAbilities.vue';
import SheetBuild from '../components/SheetBuild.vue';
import SheetGear from '../components/SheetGear.vue';
import Conditions from '../components/Conditions.vue';
import PlayerPicker from '../components/PlayerPicker.vue';
import TransferItem from '../components/TransferItem.vue';
import SheetSkills from '../components/SheetSkills.vue';
import Vitals from '../components/Vitals.vue';
import { download } from '../exportSheet';
import { connected, getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ id: string; characterId: string }>();
const router = useRouter();
/** Ficha aberta a partir do mapa: o "voltar" leva de volta a ele. */
const { query } = useRoute();
const uuid = (value: unknown) => (typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : '');
const fromMap = uuid(query.mapa);
const back = fromMap
  ? { path: `/campanhas/${props.id}/mapas/${fromMap}`, query: {
    ...(uuid(query.ponto) ? { ponto: uuid(query.ponto) } : {}),
    ...(typeof query.de === 'string' ? { de: query.de } : {}),
  } }
  : { path: `/campanhas/${props.id}` };
const url = `/campaigns/${props.id}/characters/${props.characterId}`;
const { busy, error, run } = useAction();

/** `server` é o estado oficial; `draft` é o que está sendo editado. */
const server = ref<CharacterDto | null>(null);
const draft = ref<Draft | null>(null);
const campaign = ref<CampaignDto | null>(null);
const stale = ref(false);
const tab = ref('');
let baseVersion = 0;
let latest = 0;

interface Draft { name: string; sheet: SheetData; revealed: boolean; sharedWith: string[]; publicInfo: string; ownerId: string | null }
const draftOf = (c: CharacterDto): Draft => {
  const draft = structuredClone({
    name: c.name, sheet: c.sheet!, revealed: c.revealed ?? false, sharedWith: c.sharedWith ?? [],
    publicInfo: c.publicInfo ?? '', ownerId: c.ownerId ?? null,
  });
  // Fichas antigas ainda não têm este campo.
  draft.sheet.profile.abilityNotes ??= {};
  for (const a of draft.sheet.gear.attacks) a.description ??= '';
  return draft;
};
/** Campo numérico apagado vale 0 (o navegador devolve texto vazio). */
function numbers(sheet: SheetData): SheetData {
  const copy: SheetData = JSON.parse(JSON.stringify(sheet));
  const zero = (o: object, keys: string[]) => {
    const r = o as Record<string, unknown>;
    for (const k of keys) if (r[k] === '') r[k] = 0;
  };
  zero(copy.build.attributes, Object.keys(copy.build.attributes));
  zero(copy.build.adjust, Object.keys(copy.build.adjust));
  zero(copy.gear, ['carryCapacity']);
  zero(copy.build, ['prestige']);
  for (const item of copy.gear.inventory) zero(item, ['quantity', 'spaces']);
  zero(copy.statblock, ['pvMax', 'defense']);
  return copy;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
let clean: Draft | null = null;
const dirty = computed(() => !!draft.value && !same(draft.value, clean));
/** A janela flutuante pergunta antes de fechar uma ficha com alterações. */
(window as Window & { sheetDirty?: () => boolean }).sheetDirty = () => dirty.value;

function accept(data: CharacterDto, discard = false) {
  server.value = data;
  if (data.access !== 'full') return void (draft.value = null);
  if (discard || !dirty.value) {
    clean = draftOf(data);
    draft.value = draftOf(data);
    baseVersion = data.version!;
    stale.value = false;
  } else stale.value = data.version !== baseVersion;
}

async function refresh(discard = false) {
  const request = ++latest;
  try {
    const [data, info] = await Promise.all([
      api<CharacterDto>('GET', url),
      api<CampaignDto>('GET', `/campaigns/${props.id}`),
    ]);
    if (request !== latest) return;
    campaign.value = info;
    accept(data, discard);
    error.value = '';
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 401)) {
      clean = draft.value;
      return void router.push(back);
    }
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar';
  }
}

const socket = getSocket();
const onChange = (e: { characterId: string }) => e.characterId === props.characterId && void refresh();
const onCampaign = (e: { campaignId: string }) => e.campaignId === props.id && void refresh();
const listeners = [
  ['connect', () => void refresh()],
  [ServerEvents.characterChanged, onChange],
  [ServerEvents.campaignChanged, onCampaign],
  [ServerEvents.accessRevoked, onCampaign],
] as const;
const warnUnload = (e: BeforeUnloadEvent) => dirty.value && e.preventDefault();
onMounted(() => {
  for (const [event, fn] of listeners) socket.on(event, fn);
  window.addEventListener('beforeunload', warnUnload);
  void refresh();
});
onUnmounted(() => {
  for (const [event, fn] of listeners) socket.off(event, fn);
  window.removeEventListener('beforeunload', warnUnload);
});
onBeforeRouteLeave(() => !dirty.value || confirm('Há alterações não salvas. Sair mesmo assim?'));

const kind = computed(() => server.value?.kind);
const can = computed(() => server.value?.can);
const derived = computed(() => (draft.value ? (({ build, gear }) => compute(build, gear.inventory))(numbers(draft.value.sheet)) : null));
const tabs = computed(() => {
  const list = kind.value === 'THREAT'
    ? [['ameaca', 'Ficha'], ['dados', 'Dados']]
    : [['geral', 'Geral'], ['dados', 'Dados'], ['build', 'Atributos'], ['pericias', 'Perícias'], ['habilidades', 'Habilidades'], ['gear', 'Combate e itens'], ['notas', 'Anotações']];
  if (can.value?.manage) list.push(['mestre', 'Mestre']);
  return list as [string, string][];
});
const current = computed(() => tab.value || tabs.value[0]![0]);

/** Ficha restrita ou livre (só o mestre troca). */
const strict = computed(() => !draft.value?.sheet.build.free);
const notes = computed(() => {
  const d = derived.value;
  if (!d) return [];
  const listed = new Set([...d.violations.map((v) => v.message), ...d.pending]);
  return d.warnings.filter((w) => !listed.has(w));
});
const fixable = computed(() => strict.value && !!draft.value && !!derived.value &&
  (derived.value.violations.length > 0 ||
    mandatorySkills(draft.value.sheet.build).some((k) => !draft.value!.sheet.build.skills[k]?.degree)));
const removed = ref<string[]>([]);
function fix() {
  const sheet = numbers(draft.value!.sheet);
  const result = conform(sheet.build, sheet.gear.inventory);
  Object.assign(draft.value!.sheet.build, result.build);
  removed.value = result.removed;
}

const save = () =>
  run(async () => {
    const d = draft.value!;
    const before = clean!;
    const body: Record<string, unknown> = { version: baseVersion };
    for (const k of ['name', 'revealed', 'sharedWith', 'publicInfo', 'ownerId'] as const) if (!same(d[k], before[k])) body[k] = d[k];
    const sheet = numbers(d.sheet);
    for (const k of Object.keys(sheet) as (keyof SheetData)[]) if (!same(sheet[k], before.sheet[k])) body[k] = sheet[k];
    const data = await api<CharacterDto>('PATCH', url, body);
    ++latest;
    accept(data, true);
  });

/** Aviso de dano massivo (p. 88), mostrado a quem aplicou o dano. */
const massive = ref('');
const vital = (stat: 'pv' | 'pe' | 'san', change: { delta: number } | { temp: number }) =>
  run(async () => {
    const before = server.value!.vitals!.pv;
    await api('POST', `${url}/vitals`, { stat, ...change });
    await refresh();
    massive.value = '';
    if (stat === 'pv' && 'delta' in change && kind.value !== 'THREAT') {
      const damage = -change.delta;
      if (before.max && damage >= before.max / 2 && server.value!.vitals!.pv.current > 0) {
        massive.value = `Dano massivo: se foi um golpe só, faça Fortitude DT ${15 + 2 * Math.floor(damage / 10)}; falhando, cai a 0 PV.`;
      }
    }
  });

/** Condições do capítulo 4 (p. 88). */
const status = computed(() => {
  const v = server.value?.vitals;
  const list: string[] = [];
  if (!v || kind.value === 'THREAT') return list;
  if (v.pv.max && v.pv.current === 0) list.push('Inconsciente e morrendo');
  else if (v.pv.current <= v.pv.max / 2 && v.pv.max) list.push('Machucado');
  if (v.san.max && v.san.current === 0) list.push('Enlouquecendo');
  else if (v.san.current < v.san.max / 2) list.push('Perturbado');
  return list;
});

const restFactor = ref(1);
const restAmount = computed(() => Math.floor((server.value?.derived?.peLimit ?? 0) * restFactor.value));
const rest = (stats: ('pv' | 'pe' | 'san')[]) =>
  run(async () => {
    if (restAmount.value) for (const stat of stats) await api('POST', `${url}/vitals`, { stat, delta: restAmount.value });
    await refresh();
  });

const finish = () =>
  run(async () => {
    if (!confirm('Concluir a criação? Depois disso, atributos, classe e NEX só mudam com o mestre ou se ele liberar.')) return;
    accept(await api<CharacterDto>('PATCH', url, { version: baseVersion, inCreation: false }), true);
  });
const reopen = () =>
  run(async () => accept(await api<CharacterDto>('PATCH', url, { version: baseVersion, inCreation: true }), true));
const remove = () =>
  run(async () => {
    if (!confirm('Excluir esta ficha definitivamente?')) return;
    await api('DELETE', url);
    clean = draft.value;
    await router.push(back);
  });

const players = computed(() => campaign.value?.members.filter((m) => m.role === 'PLAYER') ?? []);
const profileFields = { history: 'História', appearance: 'Aparência', personality: 'Personalidade', traits: 'Características adicionais' } as const;
const noteTypes = { anotacao: 'Anotação', objetivo: 'Objetivo', pista: 'Pista descoberta', informacao: 'Informação importante' };
const threatFields = { attributes: 'Atributos', skills: 'Perícias', resistances: 'Resistências', attacks: 'Ataques', abilities: 'Habilidades', notes: 'Anotações' } as const;
</script>

<template>
  <p class="row wrap">
    <RouterLink class="voltar" :to="back">{{ fromMap ? 'Voltar ao mapa' : 'Voltar à campanha' }}</RouterLink>
    <RouterLink class="voltar" :to="`/campanhas/${id}/regras`">Consultar regras</RouterLink>
  </p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="!server" class="muted">Carregando…</p>
  <section v-else-if="server.access === 'public'" class="panel">
    <h1>{{ server.name }}</h1>
    <Portrait :base="url" :src="server.portrait" :name="server.name" :editable="false" />
    <p class="pre">{{ server.publicInfo || 'Nenhuma informação liberada.' }}</p>
  </section>
  <template v-else-if="draft">
    <div class="row between">
      <h1>{{ server.name }}</h1>
      <span class="tag" :class="{ off: !connected }">{{ connected ? 'Ao vivo' : 'Reconectando…' }}</span>
    </div>

    <Portrait :base="url" :src="server.portrait" :name="server.name" :editable="can!.profile" @changed="refresh()" />

    <div class="vitals">
      <Vitals
        v-for="stat in kind === 'THREAT' ? (['pv'] as const) : (['pv', 'pe', 'san'] as const)"
        :key="stat" :label="stat.toUpperCase()" :vital="server.vitals![stat]" :disabled="!can!.vitals || busy"
        @delta="(delta) => vital(stat, { delta })" @temp="(temp) => vital(stat, { temp })"
      />
    </div>
    <p v-if="!can!.vitals" class="muted">O mestre bloqueou a alteração de PV, PE e SAN.</p>
    <p v-if="status.length || massive" class="status" role="status">
      <span v-for="t in status" :key="t" class="tag off">{{ t }}</span>
      <span v-if="massive" class="error">{{ massive }}</span>
    </p>
    <Conditions
      :campaign-id="id" :character-id="characterId" :active="server.conditions ?? []" :editable="can!.vitals" @changed="refresh()"
    />
    <details v-if="kind !== 'THREAT' && can!.vitals" class="rest">
      <summary>Descanso (interlúdio)</summary>
      <div class="row wrap">
        <label>Condição
          <select v-model="restFactor">
            <option v-for="c in REST_CONDITIONS" :key="c.id" :value="c.factor">{{ c.name }}</option>
          </select>
        </label>
        <button class="ghost" :disabled="busy" @click="rest(['pv', 'pe'])">Dormir: +{{ restAmount }} PV e PE</button>
        <button class="ghost" :disabled="busy" @click="rest(['san'])">Relaxar: +{{ restAmount }} SAN</button>
      </div>
      <p class="muted">Pela última versão salva da ficha. Pratos e bônus de relaxar em grupo são somados à mão.</p>
    </details>
    <p v-if="kind !== 'THREAT' && derived" class="muted">
      DT de habilidades:
      <template v-for="(dc, k) in derived.abilityDc" :key="k">{{ ATTRIBUTES[k].slice(0, 3) }} {{ dc }} · </template>
    </p>
    <p v-if="kind !== 'THREAT' && derived" class="stats">
      <span>Defesa <strong>{{ derived.defense }}</strong></span>
      <span>Deslocamento <strong>{{ derived.movement }} m</strong></span>
      <span>Limite de PE por turno <strong>{{ derived.peLimit }}</strong></span>
      <span>Carga <strong :class="{ error: derived.load.overloaded }">{{ derived.load.used }}/{{ derived.load.capacity }}</strong></span>
      <span v-if="derived.resistance">RD (balístico, corte, impacto, perfuração) <strong>{{ derived.resistance }}</strong></span>
    </p>
    <div v-if="kind !== 'THREAT'" class="mode">
      <div v-if="can!.manage" class="segmented" role="group" aria-label="Modo da ficha">
        <button type="button" :class="{ active: strict }" :aria-pressed="strict" @click="draft.sheet.build.free = false">Restrita</button>
        <button type="button" :class="{ active: !strict }" :aria-pressed="!strict" @click="draft.sheet.build.free = true">Livre</button>
      </div>
      <span v-else class="tag">{{ strict ? 'Ficha restrita' : 'Ficha livre' }}</span>
      <span class="muted">{{ strict ? 'Só aparece o que as regras permitem.' : 'Sem travas: qualquer valor pode ser escolhido.' }}</span>
    </div>
    <details v-if="kind !== 'THREAT' && derived?.warnings.length" class="warnings">
      <summary>{{ derived.warnings.length }} aviso(s) sobre as regras</summary>
      <template v-if="derived.violations.length">
        <h4>Fora das regras</h4>
        <ul><li v-for="v in derived.violations" :key="v.key">{{ v.message }}</li></ul>
      </template>
      <template v-if="derived.pending.length">
        <h4>Falta escolher</h4>
        <ul><li v-for="w in derived.pending" :key="w">{{ w }}</li></ul>
      </template>
      <ul v-if="notes.length"><li v-for="w in notes" :key="w">{{ w }}</li></ul>
    </details>
    <p v-if="fixable && can!.build" class="row wrap">
      <button type="button" class="ghost" @click="fix">Ajustar às regras</button>
      <span class="muted">Treina o que é obrigatório e desfaz o que não é permitido. Nada é gravado até salvar.</span>
    </p>
    <p v-if="removed.length" class="muted" role="status">Desfeito: {{ removed.join(' ') }}</p>

    <nav class="tabs" aria-label="Partes da ficha">
      <button v-for="[key, label] in tabs" :key="key" type="button" :class="{ active: current === key }" :aria-current="current === key" @click="tab = key">{{ label }}</button>
    </nav>

    <section class="panel">
      <fieldset v-if="current === 'geral'" class="plain" :disabled="!can!.profile">
        <div class="fields">
          <label>Nome<input v-model="draft.name" maxlength="80" /></label>
          <label>Nome do jogador<input v-model="draft.sheet.profile.playerName" maxlength="60" /></label>
          <label>Idade<input v-model="draft.sheet.profile.age" maxlength="20" /></label>
          <label>Pontos de prestígio
            <input v-model.number="draft.sheet.build.prestige" type="number" min="0" :disabled="!can!.manage" />
          </label>
          <label>Patente<input :value="`${derived!.patent.name} · crédito ${derived!.patent.credit.toLowerCase()}`" disabled /></label>
        </div>
        <label v-for="(label, k) in profileFields" :key="k">{{ label }}<textarea v-model="draft.sheet.profile[k]" rows="3" maxlength="5000"></textarea></label>
      </fieldset>

      <DiceTab
        v-else-if="current === 'dados'" :key="characterId"
        :campaign-id="id" :character-id="characterId" :sheet="server.sheet!" :version="server.version!"
        :threat="kind === 'THREAT'" :master="can!.manage" :dirty="dirty"
      />

      <template v-else-if="['build', 'pericias', 'habilidades'].includes(current)">
        <AbilityDescriptions v-if="current === 'habilidades'" :sheet="draft.sheet" :derived="derived!" :editable="can!.profile" />
        <p v-if="!can!.build" class="muted">Somente leitura: o mestre controla estes dados.</p>
        <fieldset class="plain" :disabled="!can!.build">
          <SheetBuild v-if="current === 'build'" :build="draft.sheet.build" :derived="derived!" :inventory="draft.sheet.gear.inventory" :strict="strict" :master="can!.manage" />
          <SheetSkills v-else-if="current === 'pericias'" :build="draft.sheet.build" :derived="derived!" :inventory="draft.sheet.gear.inventory" :strict="strict" :master="can!.manage" />
          <SheetAbilities v-else :build="draft.sheet.build" :derived="derived!" :inventory="draft.sheet.gear.inventory" :strict="strict" />
        </fieldset>
      </template>

      <fieldset v-else-if="current === 'gear'" class="plain" :disabled="!can!.gear">
        <SheetGear :gear="draft.sheet.gear" :derived="derived!" :build="draft.sheet.build" :strict="strict" :master="can!.manage" />
        <TransferItem
          :campaign-id="id" :character-id="characterId" :inventory="draft.sheet.gear.inventory" :dirty="dirty" @changed="refresh()"
        />
      </fieldset>

      <fieldset v-else-if="current === 'notas'" class="plain" :disabled="!can!.profile">
        <p class="muted">O mestre também consegue ler estas anotações.</p>
        <div v-for="(n, i) in draft.sheet.notes" :key="i" class="entry">
          <select v-model="n.type" aria-label="Tipo de anotação">
            <option v-for="(label, k) in noteTypes" :key="k" :value="k">{{ label }}</option>
          </select>
          <textarea v-model="n.text" rows="3" aria-label="Texto da anotação" maxlength="5000"></textarea>
          <button type="button" class="link" @click="draft.sheet.notes.splice(i, 1)">Remover</button>
        </div>
        <button type="button" class="ghost" @click="draft.sheet.notes.push({ type: 'anotacao', text: '' })">Adicionar anotação</button>
      </fieldset>

      <template v-else-if="current === 'ameaca'">
        <fieldset class="plain" :disabled="!can!.manage">
          <div class="fields">
            <label>Nome<input v-model="draft.name" maxlength="80" /></label>
            <label>PV máximo<input v-model.number="draft.sheet.statblock.pvMax" type="number" min="0" /></label>
            <label>Defesa<input v-model.number="draft.sheet.statblock.defense" type="number" min="0" /></label>
            <label>Deslocamento<input v-model="draft.sheet.statblock.movement" maxlength="40" /></label>
          </div>
          <label v-for="(label, k) in threatFields" :key="k">{{ label }}<textarea v-model="draft.sheet.statblock[k]" rows="3"></textarea></label>
          <ManualAttacks :attacks="draft.sheet.gear.attacks" />
        </fieldset>
      </template>

      <fieldset v-else class="plain">
        <div class="fields">
          <label v-if="kind !== 'PC'">Nome<input v-model="draft.name" maxlength="80" /></label>
          <label v-else>Jogador dono
            <select v-model="draft.ownerId">
              <option :value="null">Ninguém</option>
              <option v-for="p in players" :key="p.userId" :value="p.userId">{{ p.name }}</option>
            </select>
          </label>
        </div>
        <label class="check"><input v-model="draft.revealed" type="checkbox" />Mostrar a todos os jogadores (somente o nome e o texto abaixo)</label>
        <PlayerPicker v-if="!draft.revealed && players.length" v-model="draft.sharedWith" :players="players" label="Ou mostrar só para:" />
        <label>Informação liberada<textarea v-model="draft.publicInfo" rows="3" maxlength="5000"></textarea></label>
        <button v-if="kind === 'PC' && !server.inCreation" type="button" class="ghost" :disabled="dirty || busy" @click="reopen">Reabrir criação para o jogador</button>
      </fieldset>
    </section>

    <div class="savebar">
      <span v-if="stale" class="error">A ficha mudou em outro lugar. <button class="link" @click="refresh(true)">Descartar minhas alterações e recarregar</button></span>
      <span v-else class="muted">{{ dirty ? 'Alterações não salvas' : 'Tudo salvo' }}</span>
      <span class="row">
        <button v-if="server.inCreation" class="ghost" :disabled="dirty || busy" @click="finish">Concluir criação</button>
        <button v-if="dirty && !stale" class="ghost" :disabled="busy" @click="refresh(true)">Descartar</button>
        <button :disabled="!dirty || busy || stale" @click="save">Salvar</button>
      </span>
    </div>
    <div class="row wrap export">
      <span class="muted">Exportar{{ dirty ? ' (a última versão salva)' : '' }}:</span>
      <button type="button" class="ghost" @click="download(server, 'txt')">Texto para ler</button>
      <button type="button" class="ghost" @click="download(server, 'json')">Cópia em JSON</button>
    </div>
    <button v-if="can!.delete" class="danger" :disabled="busy" @click="remove">Excluir ficha</button>
  </template>
</template>
