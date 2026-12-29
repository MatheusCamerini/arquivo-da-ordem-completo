<script setup lang="ts">
import type { StorageDto } from '@ordem/shared';
import { onMounted, ref } from 'vue';
import { api } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ campaignId: string; name: string }>();
const { busy, error, run } = useAction();
const usage = ref<StorageDto | null>(null);
const DAY = 24 * 60 * 60 * 1000;

// Preferências deste navegador; se o armazenamento falhar, só não lembra.
const key = (what: string) => `ordem.backup.${what}.${props.campaignId}`;
const read = (what: string) => {
  try { return localStorage.getItem(key(what)) ?? ''; } catch { return ''; }
};
const keep = (what: string, value: string) => {
  try { localStorage.setItem(key(what), value); } catch { /* sem armazenamento */ }
};
const automatic = ref(read('auto') === '1');
const last = ref(Number(read('last')) || 0);

const download = () =>
  run(async () => {
    const res = await fetch(`/api/campaigns/${props.campaignId}/backup`);
    if (!res.ok) throw new Error('Não foi possível gerar o backup.');
    // blob() falha se a transferência for cortada: arquivo pela metade não é salvo.
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    const safe = props.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'campanha';
    link.download = `backup ${safe} ${new Date().toLocaleDateString('sv')}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    last.value = Date.now();
    keep('last', String(last.value));
  });

function toggle() {
  keep('auto', automatic.value ? '1' : '0');
  if (automatic.value && Date.now() - last.value > DAY) void download();
}
const size = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

onMounted(async () => {
  if (automatic.value && Date.now() - last.value > DAY) await download();
  try {
    usage.value = await api<StorageDto>('GET', `/campaigns/${props.campaignId}/storage`);
  } catch { /* o resto do painel continua valendo */ }
});
</script>

<template>
  <section class="panel block">
    <h2>Backup e espaço</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p class="muted">Um arquivo ZIP com fichas, mapas, marcadores, regras, rolagens e imagens. Guarde só com você: ele tem os segredos.</p>
    <div class="row wrap">
      <button type="button" :disabled="busy" @click="download">{{ busy ? 'Gerando…' : 'Baixar backup' }}</button>
      <span class="muted">{{ last ? `Último neste navegador: ${new Date(last).toLocaleString('pt-BR')}` : 'Nenhum backup neste navegador ainda.' }}</span>
    </div>
    <label class="check"><input v-model="automatic" type="checkbox" @change="toggle" />Baixar sozinho quando eu abrir a campanha (no máximo uma vez por dia)</label>
    <template v-if="usage">
      <h3>Espaço no banco</h3>
      <progress :value="usage.database" :max="usage.limit" aria-label="Espaço usado no banco"></progress>
      <p>{{ size(usage.database) }} de {{ size(usage.limit) }} do plano gratuito (o banco inteiro).</p>
      <p class="muted">Desta campanha: mapas {{ size(usage.maps) }}, retratos {{ size(usage.portraits) }}, fichas {{ size(usage.sheets) }}.</p>
    </template>
  </section>
</template>
