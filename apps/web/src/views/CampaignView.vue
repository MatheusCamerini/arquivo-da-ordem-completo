<script setup lang="ts">
import { ServerEvents, type CampaignDto, type InviteDto } from '@ordem/shared';
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, ApiError } from '../api';
import BackupPanel from '../components/BackupPanel.vue';
import CombatPanel from '../components/CombatPanel.vue';
import CharacterList from '../components/CharacterList.vue';
import MapList from '../components/MapList.vue';
import MasterPanel from '../components/MasterPanel.vue';
import RollLog from '../components/RollLog.vue';
import { connected, getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ id: string }>();
const router = useRouter();
const campaign = ref<CampaignDto | null>(null);
const invites = ref<InviteDto[]>([]);
const { busy, error, run } = useAction();
let latest = 0;

/** Sempre busca o estado oficial; respostas antigas são descartadas. */
async function refresh() {
  const request = ++latest;
  try {
    const data = await api<CampaignDto>('GET', `/campaigns/${props.id}`);
    const list = data.role === 'MASTER' ? await api<InviteDto[]>('GET', `/campaigns/${props.id}/invites`) : [];
    if (request !== latest) return;
    campaign.value = data;
    invites.value = list;
    error.value = '';
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return void router.push('/');
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar';
  }
}

const onChange = (event: { campaignId: string }) => event.campaignId === props.id && void refresh();
const onRevoked = (event: { campaignId: string }) => event.campaignId === props.id && void router.push('/');

const socket = getSocket();
const listeners = [
  ['connect', refresh],
  [ServerEvents.campaignChanged, onChange],
  [ServerEvents.presenceChanged, onChange],
  [ServerEvents.accessRevoked, onRevoked],
] as const;

onMounted(() => {
  for (const [event, fn] of listeners) socket.on(event, fn);
  void refresh();
});
onUnmounted(() => {
  for (const [event, fn] of listeners) socket.off(event, fn);
});

const leave = () =>
  run(async () => {
    if (!confirm('Sair desta campanha?')) return;
    await api('POST', `/campaigns/${props.id}/leave`);
    await router.push('/');
  });
</script>

<template>
  <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="refresh">Recarregar</button></p>
  <p v-if="!campaign" class="muted">Carregando…</p>
  <template v-else>
    <div class="row between">
      <h1>{{ campaign.name }}</h1>
      <span class="tag" :class="{ off: !connected }">{{ connected ? 'Ao vivo' : 'Reconectando…' }}</span>
    </div>
    <p><RouterLink :to="`/campanhas/${id}/regras`">Consultar regras</RouterLink></p>
    <CombatPanel :key="'c' + campaign.id" :campaign-id="campaign.id" :master="campaign.role === 'MASTER'" />
    <CharacterList :key="campaign.id" :campaign="campaign" />
    <MapList :key="'m' + campaign.id" :campaign="campaign" />
    <section class="panel block">
      <h2>Rolagens</h2>
      <p class="muted">Para rolar, abra uma ficha e use a aba “Dados”.</p>
      <RollLog :key="'r' + campaign.id" :campaign-id="campaign.id" />
    </section>
    <BackupPanel v-if="campaign.role === 'MASTER'" :key="'b' + campaign.id" :campaign-id="campaign.id" :name="campaign.name" />
    <MasterPanel v-if="campaign.role === 'MASTER'" :campaign="campaign" :invites="invites" @changed="refresh" />
    <section v-else class="panel">
      <h2>Equipe</h2>
      <ul class="list">
        <li v-for="m in campaign.members" :key="m.userId">
          <span>{{ m.name }}</span><span class="tag">{{ m.role === 'MASTER' ? 'Mestre' : 'Jogador' }}</span>
        </li>
      </ul>
      <button class="ghost" :disabled="busy" @click="leave">Sair da campanha</button>
    </section>
  </template>
</template>
