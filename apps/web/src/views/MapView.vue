<script setup lang="ts">
import { CATALOG, describeItem, KIND_NAMES } from '@ordem/rules';
import { type CampaignDto, ServerEvents, type CharacterSummaryDto, type MapDto, type MapListDto, type MarkerDto, type MarkerItem, type MarkerStatusValue, type TokenStyle } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ItemDocument from '../components/ItemDocument.vue';
import MapTokens from '../components/MapTokens.vue';
import TokenMenu from '../components/TokenMenu.vue';
import TokenStyler from '../components/TokenStyler.vue';
import PlayerPicker from '../components/PlayerPicker.vue';
import CombatPanel from '../components/CombatPanel.vue';
import SheetWindows from '../components/SheetWindows.vue';
import { openWindow } from '../windows';
import { api, ApiError } from '../api';
import { connected, getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ id: string; mapId: string }>();
const router = useRouter();
const route = useRoute();
/** Ponto a reabrir quando se volta de uma ficha. */
let reopen = typeof route.query.ponto === 'string' ? route.query.ponto : '';
/** Mapas por onde se passou para chegar aqui, do mais antigo ao anterior. */
const trail = typeof route.query.de === 'string' ? route.query.de.split(',').filter((x) => /^[0-9a-f-]{36}$/.test(x)) : [];
const mapLink = (target: string, past: string[]) =>
  ({ path: `/campanhas/${props.id}/mapas/${target}`, query: past.length ? { de: past.slice(-10).join(',') } : {} });
/** Atravessar para o mapa de onde se veio é o mesmo que voltar. */
const portalLink = (target: string) =>
  mapLink(target, target === trail.at(-1) ? trail.slice(0, -1) : [...trail, props.mapId]);
/** Endereço da ficha que lembra de onde ela foi aberta. */
const sheetLink = (characterId: string, ponto?: string) => ({
  path: `/campanhas/${props.id}/fichas/${characterId}`,
  query: { mapa: props.mapId, ...(ponto ? { ponto } : {}), ...(trail.length ? { de: trail.join(',') } : {}) },
});
const url = `/campaigns/${props.id}/maps/${props.mapId}`;
const { busy, error, run } = useAction();
const map = ref<MapDto | null>(null);
const folders = ref<MapListDto['folders']>([]);
/** Fichas que o mestre pode colocar num marcador. */
const cast = ref<CharacterSummaryDto[]>([]);
/** Todas as fichas (para tokens) e os outros mapas (para portais). */
const sheets = ref<CharacterSummaryDto[]>([]);
const otherMaps = ref<MapListDto['maps']>([]);
const master = computed(() => map.value?.fog !== undefined);
const players = ref<CampaignDto['members']>([]);
const previous = ref<MapListDto['maps'][number] | null>(null);
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const data = await api<MapDto>('GET', url);
    const list = data.fog !== undefined || trail.length ? await api<MapListDto>('GET', `/campaigns/${props.id}/maps`) : null;
    const all = await api<CharacterSummaryDto[]>('GET', `/campaigns/${props.id}/characters`);
    if (request !== latest) return;
    sheets.value = all;
    cast.value = all.filter((c) => c.kind !== 'PC');
    otherMaps.value = list?.maps.filter((g) => g.id !== props.mapId) ?? [];
    previous.value = list?.maps.find((g) => g.id === trail.at(-1)) ?? null;
    if (data.fog !== undefined) players.value = (await api<CampaignDto>('GET', `/campaigns/${props.id}`)).members.filter((p) => p.role === 'PLAYER');
    if (tokenId.value && !data.tokens.some((t) => t.id === tokenId.value)) tokenId.value = '';
    map.value = data;
    folders.value = list?.folders ?? [];
    if (selected.value && !data.markers.some((m) => m.id === selected.value)) close();
    const back = data.markers.find((m) => m.id === reopen);
    reopen = '';
    if (back) select(back);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return void router.push(`/campanhas/${props.id}`);
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar';
  }
}
const socket = getSocket();
const onChange = (e: { campaignId: string }) => e.campaignId === props.id && void refresh();
const listeners = [['connect', refresh], [ServerEvents.mapChanged, onChange], [ServerEvents.characterChanged, onChange], [ServerEvents.accessRevoked, onChange]] as const;
onMounted(() => {
  for (const [event, fn] of listeners) socket.on(event, fn);
  void refresh();
});
onUnmounted(() => {
  for (const [event, fn] of listeners) socket.off(event, fn);
});

const image = computed(() => `/api${url}/image?v=${map.value!.version}`);
const zoom = ref(1);
/** Só muda a tela de quem clica; fica lembrado neste navegador. */
const showMarkers = ref(true);
try {
  showMarkers.value = localStorage.getItem('ver-marcadores') !== 'nao';
} catch { /* sem armazenamento, vale o padrão */ }
function toggleMarkers() {
  showMarkers.value = !showMarkers.value;
  try {
    localStorage.setItem('ver-marcadores', showMarkers.value ? 'sim' : 'nao');
  } catch { /* só não lembra da escolha */ }
}
const showNames = ref(true);
try {
  showNames.value = localStorage.getItem('ver-nomes') !== 'nao';
} catch { /* sem armazenamento, vale o padrão */ }
function toggleNames() {
  showNames.value = !showNames.value;
  try {
    localStorage.setItem('ver-nomes', showNames.value ? 'sim' : 'nao');
  } catch { /* só não lembra da escolha */ }
}
type Mode = 'ver' | 'revelar' | 'esconder' | 'marcar' | 'mover';
const mode = ref<Mode>('ver');
const modes = { ver: 'Navegar', revelar: 'Revelar área', esconder: 'Esconder área', marcar: 'Novo marcador' } as const;

/** Um único desenho com todas as células ainda escondidas (prévia do mestre). */
const fogPath = computed(() => {
  const m = map.value;
  if (!m?.fog) return '';
  let d = '';
  for (let i = 0; i < m.fog.length; i++) {
    if (m.fog[i] === '1') continue;
    const x = (i % m.cols) * m.cellSize;
    const y = Math.floor(i / m.cols) * m.cellSize;
    d += `M${x} ${y}h${Math.min(m.cellSize, m.width - x)}v${Math.min(m.cellSize, m.height - y)}H${x}z`;
  }
  return d;
});
const covered = (p: { x: number; y: number }) => {
  const m = map.value!;
  return !!m.fog && m.fog[Math.floor(p.y / m.cellSize) * m.cols + Math.floor(p.x / m.cellSize)] !== '1';
};

const drag = ref<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
function point(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect();
  const m = map.value!;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.round(v)));
  return {
    x: clamp(((event.clientX - box.left) / box.width) * m.width, m.width),
    y: clamp(((event.clientY - box.top) / box.height) * m.height, m.height),
  };
}
const painting = computed(() => mode.value === 'revelar' || mode.value === 'esconder');
function down(event: PointerEvent) {
  if (!painting.value) return;
  (event.currentTarget as SVGElement).setPointerCapture(event.pointerId);
  const p = point(event);
  drag.value = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
}
function move(event: PointerEvent) {
  if (!drag.value) return;
  const p = point(event);
  drag.value = { ...drag.value, x2: p.x, y2: p.y };
}
const box = computed(() => {
  const d = drag.value;
  return d && { x: Math.min(d.x1, d.x2), y: Math.min(d.y1, d.y2), w: Math.abs(d.x2 - d.x1), h: Math.abs(d.y2 - d.y1) };
});
const paint = (body: object) =>
  run(async () => {
    await api('POST', `${url}/fog`, body);
    await refresh();
  });
function up() {
  const d = box.value;
  if (!d) return;
  drag.value = null;
  const cell = map.value!.cellSize;
  const x = Math.floor(d.x / cell);
  const y = Math.floor(d.y / cell);
  void paint({
    reveal: mode.value === 'revelar', x, y,
    w: Math.floor((d.x + d.w) / cell) - x + 1,
    h: Math.floor((d.y + d.h) / cell) - y + 1,
  });
}
const paintAll = (reveal: boolean) =>
  confirm(reveal ? 'Revelar o mapa inteiro?' : 'Esconder o mapa inteiro?') && paint({ reveal, all: true });

/* janelas de ficha */
const open = (characterId: string, name?: string) =>
  openWindow(props.id, characterId, name ?? sheets.value.find((c) => c.id === characterId)?.name ?? 'Ficha');
function openChoice(event: Event) {
  const select = event.target as HTMLSelectElement;
  if (select.value) open(select.value);
  select.value = '';
}

/* entregar itens */
const takers = computed(() => sheets.value.filter((c) => c.kind !== 'THREAT')
  .sort((a, b) => Number(b.kind === 'PC') - Number(a.kind === 'PC')));
const receiver = ref('');
const take = ref(true);
const given = ref('');
/** Só dá para entregar o que já está salvo no ponto. */
const isSaved = (item: MarkerItem, i: number) => {
  const s = marker.value?.items?.[i];
  return !!s && s.name === item.name && s.description === item.description && (s.catalogId ?? null) === item.catalogId && s.docId === item.docId;
};
const give = (i: number) =>
  run(async () => {
    const name = draft.value!.items[i]!.name;
    await api('POST', `${url}/markers/${selected.value}/give`, { characterId: receiver.value, index: i, name, take: take.value });
    if (take.value) draft.value!.items.splice(i, 1);
    given.value = `${name} foi para o inventário de ${takers.value.find((c) => c.id === receiver.value)?.name}.`;
    await refresh();
  });

/* tokens */
const tokenId = ref('');
const token = computed(() => map.value?.tokens.find((t) => t.id === tokenId.value));
function selectToken(id: string) {
  close();
  tokenId.value = id;
}
const newToken = ref('');
const offMap = computed(() => sheets.value.filter((c) => !map.value?.tokens.some((t) => t.characterId === c.id)));
/** O token novo entra no meio do mapa, para ser arrastado ao lugar. */
const placeToken = () =>
  run(async () => {
    const { id } = await api<{ id: string }>('POST', `${url}/tokens`, {
      characterId: newToken.value, x: Math.floor(map.value!.width / 2), y: Math.floor(map.value!.height / 2),
    });
    newToken.value = '';
    await refresh();
    selectToken(id);
  });
async function moveToken(id: string, x: number, y: number) {
  const t = map.value!.tokens.find((n) => n.id === id)!;
  const back = { x: t.x, y: t.y };
  Object.assign(t, { x, y });
  error.value = '';
  try {
    await api('PATCH', `${url}/tokens/${id}`, { x, y });
  } catch (e) {
    Object.assign(t, back);
    error.value = e instanceof Error ? e.message : 'Não foi possível mover';
  }
  await refresh();
}
const tokenHidden = (hidden: boolean) =>
  run(async () => {
    await api('PATCH', `${url}/tokens/${tokenId.value}`, { hidden });
    await refresh();
  });
const menu = ref<{ id: string; x: number; y: number } | null>(null);
const menuToken = computed(() => map.value?.tokens.find((t) => t.id === menu.value?.id));
const styleToken = (style: TokenStyle, target = token.value!) =>
  run(async () => {
    await api('PUT', `/campaigns/${props.id}/characters/${target.characterId}/token-style`, style);
    await refresh();
  });
const removeToken = () =>
  run(async () => {
    await api('DELETE', `${url}/tokens/${tokenId.value}`);
    tokenId.value = '';
    await refresh();
  });
const showTarget = (mapId: string) =>
  run(async () => {
    await api('PATCH', `/campaigns/${props.id}/maps/${mapId}`, { visible: true });
    await refresh();
  });

/* marcadores */
interface Draft {
  title: string; publicText: string; secretText: string; status: MarkerStatusValue; items: MarkerItem[];
  npcs: { characterId: string; released: boolean }[];
  portalMapId: string | null;
}
const selected = ref('');
const draft = ref<Draft | null>(null);
const marker = computed(() => map.value?.markers.find((m) => m.id === selected.value));
function select(m: MarkerDto) {
  tokenId.value = '';
  selected.value = m.id;
  given.value = '';
  draft.value = master.value
    ? structuredClone({
        title: m.title, publicText: m.publicText ?? '', secretText: m.secretText ?? '', status: m.status,
        items: (m.items ?? []).map((i) => ({ name: i.name, description: i.description, released: !!i.released, catalogId: i.catalogId ?? null, docId: i.docId })),
        npcs: (m.npcs ?? []).map((n) => ({ characterId: n.characterId!, released: !!n.released })),
        portalMapId: m.portal?.mapId ?? null,
      })
    : null;
}
function close() {
  selected.value = '';
  draft.value = null;
}
function click(event: PointerEvent) {
  if (mode.value !== 'marcar' && mode.value !== 'mover') return;
  const p = point(event);
  const moving = mode.value === 'mover';
  mode.value = 'ver';
  void run(async () => {
    if (moving) {
      await api('PATCH', `${url}/markers/${selected.value}`, p);
      return refresh();
    }
    const { id } = await api<{ id: string }>('POST', `${url}/markers`, { ...p, title: 'Novo marcador' });
    await refresh();
    const created = map.value?.markers.find((m) => m.id === id);
    if (created) select(created);
  });
}
const npcChoice = ref('');
const sheetFor = (id: string) => cast.value.find((c) => c.id === id);
const available = computed(() => cast.value.filter((c) => !draft.value?.npcs.some((n) => n.characterId === c.id)));
function addNpc() {
  if (npcChoice.value) draft.value!.npcs.push({ characterId: npcChoice.value, released: false });
  npcChoice.value = '';
}
/** Item novo no ponto: do catálogo do sistema ou escrito pelo mestre. */
const choice = ref('');
function addItem() {
  const item = CATALOG.find((c) => c.id === choice.value);
  draft.value!.items.push({
    name: item?.name ?? '', description: item ? describeItem(item) : '', released: false, catalogId: item?.id ?? null,
  });
  choice.value = '';
}
const saved = ref(false);
const saveMarker = () =>
  run(async () => {
    await api('PATCH', `${url}/markers/${selected.value}`, draft.value);
    await refresh();
    saved.value = true;
    setTimeout(() => (saved.value = false), 2000);
  });
const removeMarker = () =>
  run(async () => {
    if (!confirm('Excluir este marcador?')) return;
    await api('DELETE', `${url}/markers/${selected.value}`);
    close();
    await refresh();
  });

const change = (body: object) =>
  run(async () => {
    await api('PATCH', url, body);
    await refresh();
  });
const rename = (event: Event) => {
  const name = (event.target as HTMLInputElement).value.trim();
  if (name && name !== map.value!.name) void change({ name });
};
const useVariant = (event: Event) =>
  run(async () => {
    await api('PUT', `${url}/variant`, { variantId: (event.target as HTMLSelectElement).value || null });
    await refresh();
  });
const variantName = ref('');
const addVariant = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  void run(async () => {
    const name = variantName.value.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Versão';
    const res = await fetch(`/api${url}/variants?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'content-type': file.type }, body: file });
    if (!res.ok) throw new Error((await res.json().catch(() => undefined))?.message ?? 'Não foi possível enviar a imagem');
    variantName.value = '';
    await refresh();
  });
};
const removeVariant = (variantId: string, name: string) =>
  run(async () => {
    if (!confirm(`Excluir a versão “${name}”?`)) return;
    await api('DELETE', `${url}/variants/${variantId}`);
    await refresh();
  });
const destroy = () =>
  run(async () => {
    if (!confirm('Excluir este mapa e os marcadores dele?')) return;
    await api('DELETE', url);
    await router.push(`/campanhas/${props.id}`);
  });
const statuses = { HIDDEN: 'Escondido', VISIBLE: 'Aparece no mapa', DISCOVERED: 'Descoberto (abre o conteúdo)' };
const radius = computed(() => Math.max(map.value!.width, map.value!.height) / 70);
</script>

<template>
  <p class="row wrap">
    <RouterLink v-if="previous" :to="mapLink(previous.id, trail.slice(0, -1))">Voltar para {{ previous.name }}</RouterLink>
    <RouterLink :to="`/campanhas/${id}`">Voltar à campanha</RouterLink>
  </p>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="!map" class="muted">Carregando…</p>
  <template v-else>
    <div class="row between">
      <h1>{{ map.name }}</h1>
      <span class="tag" :class="{ off: !connected }">{{ connected ? 'Ao vivo' : 'Reconectando…' }}</span>
    </div>

    <div class="toolbar">
      <div v-if="master" class="segmented" role="group" aria-label="Ferramenta">
        <button v-for="(label, key) in modes" :key="key" type="button" :class="{ active: mode === key }" :aria-pressed="mode === key" @click="mode = key">{{ label }}</button>
      </div>
      <div class="row wrap">
        <label class="check">Zoom<input v-model.number="zoom" type="range" min="1" max="4" step="0.25" /></label>
        <label class="check"><input type="checkbox" :checked="showMarkers" @change="toggleMarkers" />Ver marcadores</label>
        <label class="check"><input type="checkbox" :checked="showNames" @change="toggleNames" />Ver nomes</label>
        <label v-if="sheets.length" class="check">Janela
          <select @change="openChoice">
            <option value="">Abrir ficha…</option>
            <option v-for="c in sheets" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <template v-if="master">
          <label v-if="map.variants?.length" class="check">Versão
            <select :value="map.variantId ?? ''" :disabled="busy" @change="useVariant">
              <option value="">Original</option>
              <option v-for="v in map.variants" :key="v.id" :value="v.id">{{ v.name }}</option>
            </select>
          </label>
          <button class="ghost" :disabled="busy" @click="paintAll(true)">Revelar tudo</button>
          <button class="ghost" :disabled="busy" @click="paintAll(false)">Esconder tudo</button>
          <label class="check"><input type="checkbox" :checked="map.visible" @change="change({ visible: !map.visible })" />Mostrar aos jogadores</label>
          <PlayerPicker
            v-if="players.length" :players="players" :model-value="map.onlyFor ?? []"
            :label="map.onlyFor?.length ? 'Só quem está marcado vê:' : 'Todos veem. Para limitar, marque:'"
            @update:model-value="change({ onlyFor: $event })"
          />
        </template>
      </div>
    </div>
    <p v-if="painting" class="muted">Arraste sobre o mapa para marcar a área.</p>
    <p v-else-if="mode === 'marcar' || mode === 'mover'" class="muted">Toque no ponto do mapa.</p>

    <div class="map-layout">
      <div class="map-scroll">
        <div class="stage" :style="{ width: zoom * 100 + '%' }">
          <img :src="image" :width="map.width" :height="map.height" :alt="`Mapa ${map.name}`" draggable="false" />
          <svg
            :viewBox="`0 0 ${map.width} ${map.height}`" :class="{ painting }"
            @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="drag = null" @click="click($event as PointerEvent)"
          >
            <path v-if="master" class="fog" :d="fogPath" />
            <rect v-if="box" class="selection" :x="box.x" :y="box.y" :width="box.w" :height="box.h" />
            <g
              v-for="m in map.markers" v-show="showMarkers || m.id === selected || mode === 'marcar'" :key="m.id" class="marker" :class="[m.status.toLowerCase(), { selected: m.id === selected }]"
              role="button" tabindex="0" :aria-label="m.title" :transform="`translate(${m.x} ${m.y})`"
              @click="mode === 'ver' && ($event.stopPropagation(), select(m))" @keydown.enter="select(m)"
            >
              <circle :r="radius" />
              <circle class="core" :r="radius / 3" />
            </g>
          </svg>
          <TokenMenu
            v-if="menu && menuToken" :token="menuToken" :busy="busy" :x="menu.x" :y="menu.y"
            @change="styleToken($event, menuToken)" @refresh="refresh" @close="menu = null"
          />
          <MapTokens
            :tokens="map.tokens" :width="map.width" :height="map.height" :step="map.cellSize"
            :active="mode === 'ver'" :names="showNames" :selected="tokenId" @select="selectToken" @move="moveToken" @menu="(id, x, y) => (menu = { id, x, y })"
          />
        </div>
      </div>

      <aside class="panel map-side">
        <template v-if="token">
          <h2>{{ token.name }}</h2>
          <p v-if="token.conditions?.length" class="notice">{{ token.conditions.join(', ') }}</p>
          <p v-if="token.movable" class="muted">Arraste o token no mapa, ou use as setas do teclado.</p>
          <div v-if="token.characterId" class="row wrap">
            <button type="button" class="ghost" @click="open(token.characterId!, token.name)">Abrir em janela</button>
            <RouterLink :to="sheetLink(token.characterId)">Abrir a ficha</RouterLink>
          </div>
          <template v-if="master">
            <p v-if="covered(token)" class="notice">Este token está sob a névoa: só o dono o vê.</p>
            <label class="check"><input type="checkbox" :checked="!token.hidden" :disabled="busy" @change="tokenHidden(!token.hidden)" />Jogadores veem este token</label>
          </template>
          <TokenStyler v-if="token.editable" :token="token" :busy="busy" @change="styleToken" @refresh="refresh" />
          <div class="row wrap">
            <button class="ghost" @click="tokenId = ''">Fechar</button>
            <button v-if="master" class="link" @click="removeToken">Tirar do mapa</button>
          </div>
        </template>
        <template v-else-if="marker && draft">
          <p v-if="covered(marker)" class="notice">Este ponto está sob a névoa: os jogadores não veem.</p>
          <form @submit.prevent="saveMarker">
            <label>Título<input v-model="draft.title" required maxlength="80" /></label>
            <label>Situação
              <select v-model="draft.status"><option v-for="(label, k) in statuses" :key="k" :value="k">{{ label }}</option></select>
            </label>
            <label>O que os agentes encontram<textarea v-model="draft.publicText" rows="3" maxlength="3000"></textarea></label>
            <label>Segredo (só você lê)<textarea v-model="draft.secretText" rows="3" maxlength="3000"></textarea></label>
            <label>Portal para outro mapa
              <select v-model="draft.portalMapId">
                <option :value="null">Sem portal</option>
                <option v-for="g in otherMaps" :key="g.id" :value="g.id">{{ g.name }}{{ g.visible ? '' : ' (oculto)' }}</option>
              </select>
            </label>
            <div v-if="marker.portal" class="row wrap">
              <RouterLink :to="portalLink(marker.portal.mapId)">Ir para {{ marker.portal.name }}</RouterLink>
              <template v-if="!marker.portal.visible">
                <span class="muted">Os jogadores não veem a passagem enquanto o destino estiver oculto.</span>
                <button type="button" class="ghost" :disabled="busy" @click="showTarget(marker.portal.mapId)">Mostrar o destino</button>
              </template>
              <span v-else-if="marker.status !== 'DISCOVERED'" class="muted">Os jogadores veem a passagem quando o ponto for “Descoberto”.</span>
            </div>
            <h3>NPCs neste ponto</h3>
            <p v-if="!cast.length" class="muted">Crie fichas de NPC ou ameaça na campanha para ligá-las aqui.</p>
            <div v-for="(npc, i) in draft.npcs" :key="npc.characterId" class="npc">
              <RouterLink class="who" :to="sheetLink(npc.characterId, selected)">
                <img v-if="sheetFor(npc.characterId)?.portrait" class="avatar" :src="sheetFor(npc.characterId)!.portrait" alt="" referrerpolicy="no-referrer" />
                {{ sheetFor(npc.characterId)?.name ?? 'Ficha' }}
              </RouterLink>
              <label class="check"><input v-model="npc.released" type="checkbox" />Jogadores veem</label>
              <button type="button" class="link" @click="open(npc.characterId)">Janela</button>
              <button type="button" class="link" @click="draft.npcs.splice(i, 1)">Remover</button>
              <small v-if="npc.released && !sheetFor(npc.characterId)?.revealed" class="muted">Ficha não revelada: eles veem só o nome.</small>
            </div>
            <div v-if="available.length" class="row wrap">
              <label class="grow">NPC ou ameaça
                <select v-model="npcChoice">
                  <option value="">Escolher…</option>
                  <option v-for="c in available" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </label>
              <button type="button" class="ghost" :disabled="!npcChoice" @click="addNpc">Adicionar NPC</button>
            </div>
            <h3>Itens neste ponto</h3>
            <div v-if="draft.items.length && takers.length" class="give">
              <label class="grow">Entregar para
                <select v-model="receiver">
                  <option value="">Escolher ficha…</option>
                  <option v-for="c in takers" :key="c.id" :value="c.id">{{ c.name }}{{ c.kind === 'PC' ? '' : ' (NPC)' }}</option>
                </select>
              </label>
              <label class="check"><input v-model="take" type="checkbox" />Tirar do ponto ao entregar</label>
            </div>
            <p v-if="given" class="muted" role="status">{{ given }}</p>
            <div v-for="(item, i) in draft.items" :key="i" class="entry">
              <input v-model="item.name" required placeholder="Nome do item" aria-label="Nome do item" maxlength="80" />
              <textarea v-model="item.description" rows="2" placeholder="Descrição" aria-label="Descrição do item"></textarea>
              <label class="check"><input v-model="item.released" type="checkbox" />Liberado</label>
              <ItemDocument :doc-id="item.docId" master :item-name="item.name" @update="item.docId = $event" />
              <button v-if="receiver && isSaved(item, i)" type="button" class="ghost" :disabled="busy" @click="give(i)">Entregar</button>
              <small v-else-if="receiver" class="muted">Salve o marcador para entregar este item.</small>
              <button type="button" class="link" @click="draft.items.splice(i, 1)">Remover</button>
            </div>
            <label>Item do sistema
              <select v-model="choice">
                <option value="">Item próprio (escrever o nome)</option>
                <optgroup v-for="(label, kind) in KIND_NAMES" :key="kind" :label="label">
                  <option v-for="c in CATALOG.filter((x) => x.kind === kind)" :key="c.id" :value="c.id">{{ c.name }}</option>
                </optgroup>
              </select>
            </label>
            <button type="button" class="ghost" @click="addItem">Adicionar item</button>
            <button :disabled="busy">{{ saved ? 'Salvo' : 'Salvar marcador' }}</button>
          </form>
          <div class="row wrap">
            <button class="ghost" @click="mode = 'mover'">Mover</button>
            <button class="ghost" @click="close">Fechar</button>
            <button class="link" @click="removeMarker">Excluir marcador</button>
          </div>
        </template>
        <template v-else-if="marker">
          <h2>{{ marker.title }}</h2>
          <p v-if="marker.status !== 'DISCOVERED'" class="muted">Vocês ainda não investigaram este ponto.</p>
          <p v-else class="pre">{{ marker.publicText }}</p>
          <p v-if="marker.portal"><RouterLink :to="portalLink(marker.portal.mapId)">Atravessar para {{ marker.portal.name }}</RouterLink></p>
          <div v-for="(npc, i) in marker.npcs" :key="i" class="npc-seen">
            <img v-if="npc.portrait" class="portrait" :src="npc.portrait" :alt="`Imagem de ${npc.name}`" referrerpolicy="no-referrer" />
            <template v-if="npc.characterId">
              <RouterLink :to="sheetLink(npc.characterId, marker.id)">{{ npc.name }}</RouterLink>
              <button type="button" class="link" @click="open(npc.characterId!, npc.name)">Janela</button>
            </template>
            <strong v-else>{{ npc.name }}</strong>
            <p v-if="npc.publicInfo" class="muted pre">{{ npc.publicInfo }}</p>
          </div>
          <ul v-if="marker.items?.length" class="list">
            <li v-for="(item, i) in marker.items" :key="i">
              <span><strong>{{ item.name }}</strong><br /><span class="muted pre">{{ item.description }}</span>
                <ItemDocument v-if="item.docId" :doc-id="item.docId" :master="false" :item-name="item.name" />
              </span>
            </li>
          </ul>
          <button class="ghost" @click="close">Fechar</button>
        </template>
        <template v-else>
          <h2>Marcadores</h2>
          <p v-if="!map.markers.length" class="muted">{{ master ? 'Use “Novo marcador” para criar o primeiro.' : 'Nada marcado por enquanto.' }}</p>
          <ul v-else class="list">
            <li v-for="m in map.markers" :key="m.id">
              <button class="link" @click="select(m)">{{ m.title }}</button>
              <span v-if="master" class="muted">{{ statuses[m.status].split(' (')[0] }}</span>
            </li>
          </ul>
          <template v-if="master">
            <details class="side-group">
            <summary>Tokens</summary>
            <p v-if="!sheets.length" class="muted">Crie fichas na campanha para colocá-las no mapa.</p>
            <div v-else-if="offMap.length" class="row wrap">
              <label class="grow">Colocar ficha no mapa
                <select v-model="newToken">
                  <option value="">Escolher…</option>
                  <option v-for="c in offMap" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </label>
              <button type="button" class="ghost" :disabled="!newToken || busy" @click="placeToken">Colocar</button>
            </div>
            <p v-else class="muted">Todas as fichas já estão neste mapa.</p>
            </details>
            <details class="side-group">
            <summary>Este mapa</summary>
            <label>Nome<input :value="map.name" maxlength="80" @change="rename" /></label>
            <label v-if="folders.length">Pasta
              <select :value="map.folderId ?? ''" @change="change({ folderId: ($event.target as HTMLSelectElement).value || null })">
                <option value="">Sem pasta</option>
                <option v-for="f in folders" :key="f.id" :value="f.id">{{ f.name }}</option>
              </select>
            </label>
            </details>
            <details class="side-group">
            <summary>Versões (dia, noite, névoa…)</summary>
            <p class="muted">Mesmos marcadores, névoa e tokens; muda só a imagem, que os jogadores veem na hora. Use uma imagem do mesmo formato ({{ map.width }} × {{ map.height }}).</p>
            <ul v-if="map.variants?.length" class="list">
              <li v-for="v in map.variants" :key="v.id">
                <span>{{ v.name }}<span v-if="v.id === map.variantId" class="muted"> (em uso)</span></span>
                <button type="button" class="link" :aria-label="`Excluir a versão ${v.name}`" @click="removeVariant(v.id, v.name)">Excluir</button>
              </li>
            </ul>
            <label>Nome da nova versão<input v-model="variantName" maxlength="40" placeholder="Noite" /></label>
            <label>Imagem da versão<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="addVariant" /></label>
            </details>
            <button class="danger" :disabled="busy" @click="destroy">Excluir mapa</button>
          </template>
        </template>
      </aside>
      <div class="map-below"><CombatPanel :campaign-id="id" :master="master" /></div>
    </div>
  </template>
  <SheetWindows :campaign-id="id" />
</template>
