<script setup lang="ts">
import { ServerEvents, type RollDto } from '@ordem/shared';
import { onMounted, onUnmounted, ref } from 'vue';
import { api } from '../api';
import { getSocket } from '../socket';
import RollResult from './RollResult.vue';

const props = defineProps<{ campaignId: string }>();
const rolls = ref<RollDto[]>([]);
const error = ref('');
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const data = await api<RollDto[]>('GET', `/campaigns/${props.campaignId}/rolls`);
    if (request !== latest) return;
    rolls.value = data;
    error.value = '';
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar as rolagens';
  }
}

const socket = getSocket();
const onRolls = (e: { campaignId: string }) => e.campaignId === props.campaignId && void refresh();
onMounted(() => {
  socket.on('connect', refresh);
  socket.on(ServerEvents.rollsChanged, onRolls);
  void refresh();
});
onUnmounted(() => {
  socket.off('connect', refresh);
  socket.off(ServerEvents.rollsChanged, onRolls);
});
const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
defineExpose({ refresh });
</script>

<template>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="!rolls.length" class="muted">Nenhuma rolagem ainda.</p>
  <ol v-else class="roll-log">
    <li v-for="r in rolls" :key="r.id">
      <RollResult :roll="r" />
      <time class="muted">{{ time(r.createdAt) }}</time>
    </li>
  </ol>
</template>
