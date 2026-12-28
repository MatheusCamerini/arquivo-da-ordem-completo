<script setup lang="ts">
import { CATALOG, describeItem, KIND_NAMES } from '@ordem/rules';
import { ServerEvents, type CharacterSummaryDto, type MapDto, type MapListDto, type MarkerDto, type MarkerItem, type MarkerStatusValue } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, ApiError } from '../api';
import { connected, getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ id: string; mapId: string }>();
const router = useRouter();
const url = `/campaigns/${props.id}/maps/${props.mapId}`;
const { busy, error, run } = useAction();
const map = ref<MapDto | null>(null);
const folders = ref<MapListDto['folders']>([]);
/** Fichas que o mestre pode colocar num marcador. */
const cast = ref<CharacterSummaryDto[]>([]);
const master = computed(() => map.value?.fog !== undefined);
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const data = await api<MapDto>('GET', url);
    const list = data.fog !== undefined ? await api<MapListDto>('GET', `/campaigns/${props.id}/maps`) : null;
    const sheets = list ? await api<CharacterSummaryDto[]>('GET', `/campaigns/${props.id}/characters`) : [];
    if (request !== latest) return;
    cast.value = sheets.filter((c) => c.kind !== 'PC');
    map.value = data;
    folders.value = list?.folders ?? [];
    if (selected.value && !data.markers.some((m) => m.id === selected.value)) close();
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

/* marcadores */
interface Draft {
  title: string; publicText: string; secretText: string; status: MarkerStatusValue; items: MarkerItem[];
  npcs: { characterId: string; released: boolean }[];
}
const selected = ref('');
const draft = ref<Draft | null>(null);
const marker = computed(() => map.value?.markers.find((m) => m.id === selected.value));
function select(m: MarkerDto) {
  selected.value = m.id;
  draft.value = master.value
    ? structuredClone({
        title: m.title, publicText: m.publicText ?? '', secretText: m.secretText ?? '', status: m.status,
        items: (m.items ?? []).map((i) => ({ name: i.name, description: i.description, released: !!i.released, catalogId: i.catalogId ?? null })),
        npcs: (m.npcs ?? []).map((n) => ({ characterId: n.characterId!, released: !!n.released })),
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
  <p><RouterLink :to="`/campanhas/${id}`">Voltar à campanha</RouterLink></p>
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
        <template v-if="master">
          <button class="ghost" :disabled="busy" @click="paintAll(true)">Revelar tudo</button>
          <button class="ghost" :disabled="busy" @click="paintAll(false)">Esconder tudo</button>
          <label class="check"><input type="checkbox" :checked="map.visible" @change="change({ visible: !map.visible })" />Mostrar aos jogadores</label>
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
              v-for="m in map.markers" :key="m.id" class="marker" :class="[m.status.toLowerCase(), { selected: m.id === selected }]"
              role="button" tabindex="0" :aria-label="m.title" :transform="`translate(${m.x} ${m.y})`"
              @click="mode === 'ver' && ($event.stopPropagation(), select(m))" @keydown.enter="select(m)"
            >
              <circle :r="radius" />
              <circle class="core" :r="radius / 3" />
            </g>
          </svg>
        </div>
      </div>

      <aside class="panel">
        <template v-if="marker && draft">
          <p v-if="covered(marker)" class="notice">Este ponto está sob a névoa: os jogadores não veem.</p>
          <form @submit.prevent="saveMarker">
            <label>Título<input v-model="draft.title" required maxlength="80" /></label>
            <label>Situação
              <select v-model="draft.status"><option v-for="(label, k) in statuses" :key="k" :value="k">{{ label }}</option></select>
            </label>
            <label>O que os agentes encontram<textarea v-model="draft.publicText" rows="3" maxlength="3000"></textarea></label>
            <label>Segredo (só você lê)<textarea v-model="draft.secretText" rows="3" maxlength="3000"></textarea></label>
            <h3>NPCs neste ponto</h3>
            <p v-if="!cast.length" class="muted">Crie fichas de NPC ou ameaça na campanha para ligá-las aqui.</p>
            <div v-for="(npc, i) in draft.npcs" :key="npc.characterId" class="npc">
              <RouterLink class="who" :to="`/campanhas/${id}/fichas/${npc.characterId}`">
                <img v-if="sheetFor(npc.characterId)?.portrait" class="avatar" :src="sheetFor(npc.characterId)!.portrait" alt="" referrerpolicy="no-referrer" />
                {{ sheetFor(npc.characterId)?.name ?? 'Ficha' }}
              </RouterLink>
              <label class="check"><input v-model="npc.released" type="checkbox" />Jogadores veem</label>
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
            <div v-for="(item, i) in draft.items" :key="i" class="entry">
              <input v-model="item.name" required placeholder="Nome do item" aria-label="Nome do item" maxlength="80" />
              <textarea v-model="item.description" rows="2" placeholder="Descrição" aria-label="Descrição do item"></textarea>
              <label class="check"><input v-model="item.released" type="checkbox" />Liberado</label>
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
          <div v-for="(npc, i) in marker.npcs" :key="i" class="npc-seen">
            <img v-if="npc.portrait" class="portrait" :src="npc.portrait" :alt="`Imagem de ${npc.name}`" referrerpolicy="no-referrer" />
            <RouterLink v-if="npc.characterId" :to="`/campanhas/${id}/fichas/${npc.characterId}`">{{ npc.name }}</RouterLink>
            <strong v-else>{{ npc.name }}</strong>
            <p v-if="npc.publicInfo" class="muted pre">{{ npc.publicInfo }}</p>
          </div>
          <ul v-if="marker.items?.length" class="list">
            <li v-for="(item, i) in marker.items" :key="i">
              <span><strong>{{ item.name }}</strong><br /><span class="muted pre">{{ item.description }}</span></span>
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
            <h3>Este mapa</h3>
            <label>Nome<input :value="map.name" maxlength="80" @change="rename" /></label>
            <label v-if="folders.length">Pasta
              <select :value="map.folderId ?? ''" @change="change({ folderId: ($event.target as HTMLSelectElement).value || null })">
                <option value="">Sem pasta</option>
                <option v-for="f in folders" :key="f.id" :value="f.id">{{ f.name }}</option>
              </select>
            </label>
            <button class="danger" :disabled="busy" @click="destroy">Excluir mapa</button>
          </template>
        </template>
      </aside>
    </div>
  </template>
</template>
