<script setup lang="ts">
import { MAX_UPLOAD_BYTES, ServerEvents, type CampaignDto, type MapListDto, type MapSummaryDto } from '@ordem/shared';
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, upload } from '../api';
import { getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ campaign: CampaignDto }>();
const router = useRouter();
const master = computed(() => props.campaign.role === 'MASTER');
const base = `/campaigns/${props.campaign.id}`;
const data = ref<MapListDto | null>(null);
const { busy, error, run } = useAction();
const form = reactive({ name: '', folderId: '', file: null as File | null });
const folderName = ref('');
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const next = await api<MapListDto>('GET', `${base}/maps`);
    if (request === latest) data.value = next;
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar os mapas';
  }
}
const socket = getSocket();
const onChange = (e: { campaignId: string }) => e.campaignId === props.campaign.id && void refresh();
onMounted(() => {
  socket.on(ServerEvents.mapChanged, onChange);
  socket.on('connect', refresh);
  void refresh();
});
onUnmounted(() => {
  socket.off(ServerEvents.mapChanged, onChange);
  socket.off('connect', refresh);
});

const groups = computed(() => {
  const maps = data.value?.maps ?? [];
  const folders = data.value?.folders ?? [];
  return [
    ...folders.map((f) => ({ id: f.id as string | null, name: f.name, maps: maps.filter((m) => m.folderId === f.id) })),
    { id: null, name: folders.length ? 'Sem pasta' : '', maps: maps.filter((m) => !m.folderId) },
  ].filter((g) => g.id || g.maps.length);
});

function pick(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0] ?? null;
  form.file = file;
  if (file && !form.name) form.name = file.name.replace(/\.[^.]+$/, '').slice(0, 80);
}
const send = () =>
  run(async () => {
    if (!form.file) return;
    if (form.file.size > MAX_UPLOAD_BYTES) throw new Error('A imagem passa de 15 MB');
    const query = new URLSearchParams({ name: form.name });
    if (form.folderId) query.set('folderId', form.folderId);
    const { id } = await upload<{ id: string }>(`${base}/maps?${query}`, form.file);
    await router.push(`/campanhas/${props.campaign.id}/mapas/${id}`);
  });
const addFolder = () =>
  run(async () => {
    await api('POST', `${base}/map-folders`, { name: folderName.value });
    folderName.value = '';
    await refresh();
  });
const removeFolder = (id: string) =>
  run(async () => {
    if (!confirm('Excluir a pasta? Os mapas dela continuam, sem pasta.')) return;
    await api('DELETE', `${base}/map-folders/${id}`);
    await refresh();
  });
const size = (m: MapSummaryDto) => `${m.width} × ${m.height}`;
</script>

<template>
  <section class="panel block">
    <h2>Mapas</h2>
    <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="refresh">Recarregar</button></p>
    <p v-if="!data" class="muted">Carregando…</p>
    <p v-else-if="!groups.length" class="muted">{{ master ? 'Envie a primeira imagem abaixo.' : 'O mestre ainda não mostrou nenhum mapa.' }}</p>
    <template v-for="g in groups" :key="g.id ?? 'root'">
      <div v-if="g.name" class="row between">
        <h3>{{ g.name }}</h3>
        <button v-if="g.id" class="link" @click="removeFolder(g.id)">Excluir pasta</button>
      </div>
      <ul class="map-cards">
        <li v-for="m in g.maps" :key="m.id">
          <RouterLink :to="`/campanhas/${campaign.id}/mapas/${m.id}`">
            <span class="map-name">{{ m.name }}</span>
            <span class="muted">{{ master ? (m.visible ? 'Jogadores veem' : 'Só você vê') : size(m) }}</span>
          </RouterLink>
        </li>
      </ul>
    </template>

    <template v-if="master">
      <h3>Enviar mapa</h3>
      <form class="row wrap" @submit.prevent="send">
        <label class="grow">Imagem (JPG, PNG ou WebP, até 15 MB)
          <input type="file" accept="image/png,image/jpeg,image/webp" required @change="pick" />
        </label>
        <label class="grow">Nome do mapa<input v-model="form.name" required maxlength="80" /></label>
        <label v-if="data?.folders.length">Pasta
          <select v-model="form.folderId">
            <option value="">Sem pasta</option>
            <option v-for="f in data.folders" :key="f.id" :value="f.id">{{ f.name }}</option>
          </select>
        </label>
        <button :disabled="busy">{{ busy ? 'Enviando…' : 'Enviar mapa' }}</button>
      </form>
      <form class="row wrap folder-form" @submit.prevent="addFolder">
        <label class="grow">Nova pasta<input v-model="folderName" required maxlength="80" /></label>
        <button class="ghost" :disabled="busy">Criar pasta</button>
      </form>
    </template>
  </section>
</template>
