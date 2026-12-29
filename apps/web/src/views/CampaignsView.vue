<script setup lang="ts">
import type { CampaignSummaryDto, RestoreDto } from '@ordem/shared';
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ code?: string }>();
const router = useRouter();
const campaigns = ref<CampaignSummaryDto[] | null>(null);
const name = ref('');
const inviteCode = ref(props.code ?? '');
const { busy, error, run } = useAction();

const load = () => run(async () => (campaigns.value = await api<CampaignSummaryDto[]>('GET', '/campaigns')));
onMounted(load);

const create = () =>
  run(async () => {
    const campaign = await api<CampaignSummaryDto>('POST', '/campaigns', { name: name.value });
    await router.push(`/campanhas/${campaign.id}`);
  });

const restored = ref<RestoreDto | null>(null);
async function restore(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  restored.value = null;
  await run(async () => {
    const res = await fetch('/api/backups/restore', { method: 'POST', headers: { 'content-type': 'application/zip' }, body: file });
    const data = await res.json().catch(() => undefined);
    if (!res.ok) throw new Error(data?.message ?? 'Não foi possível restaurar o backup.');
    restored.value = data as RestoreDto;
    campaigns.value = await api<CampaignSummaryDto[]>('GET', '/campaigns');
  });
}

const join = () =>
  run(async () => {
    const { campaignId } = await api<{ campaignId: string }>('POST', '/invites/join', { code: inviteCode.value });
    await router.push(`/campanhas/${campaignId}`);
  });
</script>

<template>
  <h1>Campanhas</h1>
  <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="load">Recarregar</button></p>
  <div class="grid">
    <section class="panel">
      <h2>Suas campanhas</h2>
      <p v-if="!campaigns" class="muted">Carregando…</p>
      <p v-else-if="!campaigns.length" class="muted">Nenhuma ainda. Crie uma ou use um convite.</p>
      <ul v-else class="list">
        <li v-for="c in campaigns" :key="c.id">
          <RouterLink :to="`/campanhas/${c.id}`">{{ c.name }}</RouterLink>
          <span class="tag">{{ c.role === 'MASTER' ? 'Mestre' : 'Jogador' }}</span>
        </li>
      </ul>
    </section>
    <section class="panel">
      <h2>Restaurar um backup</h2>
      <label>Arquivo ZIP do backup<input type="file" accept=".zip,application/zip" :disabled="busy" @change="restore" /></label>
      <p class="muted">Cria uma campanha nova com o conteúdo do arquivo, com você como mestre. Nada do que já existe muda.</p>
      <p v-if="busy" role="status">Aguarde…</p>
      <div v-if="restored" role="status">
        <p><RouterLink :to="`/campanhas/${restored.id}`">Abrir {{ restored.name }}</RouterLink>: {{ restored.characters }} fichas e {{ restored.maps }} mapas.</p>
        <ul v-if="restored.warnings.length" class="muted"><li v-for="(w, i) in restored.warnings" :key="i">{{ w }}</li></ul>
      </div>
    </section>
    <section class="panel">
      <h2>Entrar com convite</h2>
      <form @submit.prevent="join">
        <label>Código<input v-model="inviteCode" required minlength="8" /></label>
        <button :disabled="busy">Entrar na campanha</button>
      </form>
    </section>
    <section class="panel">
      <h2>Criar campanha como mestre</h2>
      <form @submit.prevent="create">
        <label>Nome<input v-model="name" required minlength="2" maxlength="80" /></label>
        <button :disabled="busy">Criar</button>
      </form>
    </section>
  </div>
</template>
