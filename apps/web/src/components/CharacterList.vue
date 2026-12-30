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
const imported = ref('');
/** Cria fichas novas a partir de JSON exportado; nenhuma ficha existente é alterada. */
async function importFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = '';
  if (!files.length) return;
  imported.value = '';
  let last = '';
  const failed: string[] = [];
  await run(async () => {
    for (const [i, file] of files.entries()) {
      if (files.length > 1) imported.value = `Importando ${i + 1} de ${files.length}…`;
      try {
        let data: unknown;
        try {
          if (file.size > 380_000) throw new Error();
          data = JSON.parse(await file.text());
        } catch {
          throw new Error('não é uma cópia em JSON de uma ficha.');
        }
        last = (await api<{ id: string }>('POST', `/campaigns/${props.campaign.id}/characters/import`, data)).id;
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof Error ? e.message : 'falhou'}`);
      }
    }
  });
  await refresh();
  if (files.length === 1 && last) return void router.push(`/campanhas/${props.campaign.id}/fichas/${last}`);
  imported.value = files.length > 1 ? `${files.length - failed.length} de ${files.length} fichas importadas.` : '';
  error.value = failed.join(' · ');
}
/** Nome para mostrar o caminho de uma pasta. */
const label = (path: string) => path.split('/').join(' / ');
/** Todas as pastas, incluindo as que só têm outras pastas dentro, na ordem da árvore. */
const folderPaths = computed(() => {
  const all = new Set<string>();
  for (const c of characters.value ?? []) {
    const parts = (c.folder ?? '').split('/').filter(Boolean);
    parts.forEach((_, i) => all.add(parts.slice(0, i + 1).join('/')));
  }
  const key = (p: string) => p.split('/').join('\u0001');
  return [...all].sort((a, b) => key(a).localeCompare(key(b)));
});
const inside = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);
const closed = ref(new Set<string>());
const toggle = (key: string) => {
  if (!closed.value.delete(key)) closed.value.add(key);
};
/** Pastas do mestre primeiro; o que está sem pasta se separa por tipo. */
const groups = computed(() => {
  const list = characters.value ?? [];
  const folders = folderPaths.value.map((path) => ({
    key: `f:${path}`, path, title: path.split('/').at(-1)!, depth: path.split('/').length - 1,
    items: list.filter((c) => c.folder === path), total: list.filter((c) => inside(c.folder ?? '', path)).length,
  }));
  const loose = ([['PC', 'Personagens dos jogadores'], ['NPC', 'NPCs'], ['THREAT', 'Ameaças']] as const).map(([k, title]) => {
    const items = list.filter((c) => !c.folder && c.kind === k);
    return { key: k as string, path: '', title: title as string, depth: 0, items, total: items.length };
  });
  // O que está dentro de uma pasta fechada some junto.
  return [...folders, ...loose].filter((g) => g.total && !folderPaths.value.some((p) => closed.value.has(`f:${p}`) && g.path.startsWith(`${p}/`)));
});
const organizing = ref(false);
const marked = ref<string[]>([]);
const destination = ref('');
const newFolder = ref('');
const parent = ref('');
const put = (ids: string[], folder: string) => api('PUT', `/campaigns/${props.campaign.id}/characters/folder`, { ids, folder });
const move = () =>
  run(async () => {
    const created = [parent.value, newFolder.value.replaceAll('/', '-').trim()].filter(Boolean).join('/');
    await put(marked.value, destination.value === '*' ? created : destination.value);
    marked.value = [];
    newFolder.value = '';
    parent.value = '';
    destination.value = '';
    await refresh();
  });
/** Marca (ou desmarca) tudo de um grupo, com o que há nas pastas de dentro. */
const markGroup = (g: { path: string; items: CharacterSummaryDto[] }) => {
  const ids = (g.path ? (characters.value ?? []).filter((c) => inside(c.folder ?? '', g.path)) : g.items).map((c) => c.id);
  const all = ids.every((id) => marked.value.includes(id));
  marked.value = all ? marked.value.filter((id) => !ids.includes(id)) : [...new Set([...marked.value, ...ids])];
};
const removeMarked = () => {
  const chosen = (characters.value ?? []).filter((c) => marked.value.includes(c.id));
  const names = chosen.slice(0, 8).map((c) => c.name).join(', ') + (chosen.length > 8 ? ` e mais ${chosen.length - 8}` : '');
  if (!chosen.length || !confirm(`Excluir ${chosen.length} ficha(s): ${names}?\n\nNão dá para desfazer.`)) return;
  void run(async () => {
    try {
      for (const c of chosen) await api('DELETE', `/campaigns/${props.campaign.id}/characters/${c.id}`);
    } finally {
      marked.value = [];
      await refresh();
    }
  });
};
/** Leva uma pasta inteira, com o que há dentro, para outro lugar. */
const moveFolder = (path: string, event: Event) => {
  const select = event.target as HTMLSelectElement;
  const target = select.value === '/' ? '' : select.value;
  const moved = select.value;
  select.value = '';
  if (!moved) return;
  const next = [target, path.split('/').at(-1)!].filter(Boolean).join('/');
  void run(async () => {
    for (const from of folderPaths.value.filter((p) => inside(p, path))) {
      const ids = (characters.value ?? []).filter((c) => c.folder === from).map((c) => c.id);
      if (ids.length) await put(ids, next + from.slice(path.length));
    }
    await refresh();
  });
};
const ownerName = (id?: string | null) => props.campaign.members.find((m) => m.userId === id)?.name;
</script>

<template>
  <section class="panel block">
    <h2>Fichas</h2>
    <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="refresh">Recarregar</button></p>
    <p v-if="!characters" class="muted">Carregando…</p>
    <p v-else-if="!characters.length" class="muted">Nenhuma ficha ainda.</p>
    <template v-else>
      <div v-for="g in groups" :key="g.key" class="folder" :class="{ nested: g.depth }" :style="{ marginLeft: `${g.depth * 1.5}rem` }">
        <div class="folder-bar">
          <button type="button" class="folder-head" :aria-expanded="!closed.has(g.key)" @click="toggle(g.key)">
            <svg class="folder-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path v-if="g.path" d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.700v9.800a1.5 1.5 0 0 1-1.5 1.5h-15A1.500 1.500 0 0 1 3 18.500z" />
              <path v-else d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 8c0-3.300 3.600-6 8-6s8 2.700 8 6z" />
            </svg>
            <span class="folder-name">{{ g.title }}</span>
            <span class="count">{{ g.total }}</span>
            <span class="chevron" aria-hidden="true">{{ closed.has(g.key) ? '▸' : '▾' }}</span>
          </button>
          <button v-if="organizing" type="button" class="link" :aria-label="`Marcar todas de ${g.title}`" @click="markGroup(g)">Marcar todas</button>
          <select v-if="organizing && g.path" :aria-label="`Mover a pasta ${g.title}`" :disabled="busy" @change="moveFolder(g.path, $event)">
            <option value="">Mover esta pasta…</option>
            <option v-if="g.depth" value="/">Para fora de todas</option>
            <option v-for="p in folderPaths.filter((p) => !inside(p, g.path))" :key="p" :value="p">Para dentro de {{ label(p) }}</option>
          </select>
        </div>
        <ul v-if="!closed.has(g.key) && g.items.length" class="cards">
          <li v-for="c in g.items" :key="c.id" class="card" :class="[c.kind.toLowerCase(), { marked: marked.includes(c.id) }]">
            <input v-if="organizing" v-model="marked" type="checkbox" :value="c.id" :aria-label="`Marcar ${c.name}`" />
            <img v-if="c.portrait" class="face" :src="c.portrait" alt="" referrerpolicy="no-referrer" />
            <span v-else class="face" aria-hidden="true">{{ c.name.trim().charAt(0).toUpperCase() }}</span>
            <div class="info">
              <RouterLink class="who" :to="`/campanhas/${campaign.id}/fichas/${c.id}`">{{ c.name }}</RouterLink>
              <span class="muted">
                {{ kinds[c.kind] }}<template v-if="master && ownerName(c.ownerId)"> de {{ ownerName(c.ownerId) }}</template>
                <template v-if="master && c.revealed">, revelado</template>
                <template v-else-if="master && c.sharedWith?.length">, visto por {{ c.sharedWith.map(ownerName).filter(Boolean).join(' e ') }}</template>
              </span>
              <div v-if="c.vitals?.pv.max" class="vitals">
                <span class="pv">PV {{ c.vitals.pv.current }}/{{ c.vitals.pv.max }}</span>
                <template v-if="c.kind !== 'THREAT'">
                  <span class="pe">PE {{ c.vitals.pe.current }}/{{ c.vitals.pe.max }}</span>
                  <span class="san">SAN {{ c.vitals.san.current }}/{{ c.vitals.san.max }}</span>
                </template>
              </div>
              <span v-else-if="c.vitals" class="muted">sem classe definida</span>
            </div>
          </li>
        </ul>
      </div>
      <div v-if="master" class="row wrap">
        <button type="button" class="ghost" @click="(organizing = !organizing), (marked = [])">{{ organizing ? 'Terminar' : 'Organizar ou excluir várias' }}</button>
        <template v-if="organizing">
          <label class="grow">Mover marcadas ({{ marked.length }}) para
            <select v-model="destination">
              <option value="">Sem pasta</option>
              <option v-for="p in folderPaths" :key="p" :value="p">{{ label(p) }}</option>
              <option value="*">Nova pasta…</option>
            </select>
          </label>
          <label v-if="destination === '*'">Nome da pasta<input v-model="newFolder" maxlength="40" @keydown.enter.prevent="marked.length && newFolder.trim() && move()" /></label>
          <label v-if="destination === '*' && folderPaths.length">Dentro de
            <select v-model="parent">
              <option value="">Nenhuma</option>
              <option v-for="p in folderPaths" :key="p" :value="p">{{ label(p) }}</option>
            </select>
          </label>
          <button type="button" :disabled="busy || !marked.length || (destination === '*' && !newFolder.trim())" @click="move">Mover</button>
          <button type="button" class="danger inline" :disabled="busy || !marked.length" @click="removeMarked">Excluir marcadas ({{ marked.length }})</button>
        </template>
      </div>
    </template>
    <form class="row between new-sheet" @submit.prevent="create">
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
    <label class="import">Importar fichas (cópias em JSON)
      <input type="file" accept=".json,application/json" multiple :disabled="busy" @change="importFiles" />
      <span v-if="imported" role="status">{{ imported }}</span>
      <span class="muted">{{ master ? 'Cria uma ficha nova, sem dono.' : 'Cria uma ficha nova sua. Bônus dados pelo mestre não vêm junto.' }}</span>
    </label>
  </section>
</template>
