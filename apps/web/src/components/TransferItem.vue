<script setup lang="ts">
import type { Gear } from '@ordem/shared';
import { computed, onMounted, ref } from 'vue';
import { api } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ campaignId: string; characterId: string; inventory: Gear['inventory']; dirty: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, run } = useAction();
const targets = ref<{ id: string; name: string; npc: boolean }[]>([]);
const index = ref<number | ''>('');
const toId = ref('');
const quantity = ref(1);
const done = ref('');
const item = computed(() => (index.value === '' ? undefined : props.inventory[index.value]));
const others = computed(() => targets.value.filter((t) => t.id !== props.characterId));

onMounted(() => run(async () => {
  targets.value = await api('GET', `/campaigns/${props.campaignId}/characters/transfer-targets`);
}));

const send = () =>
  run(async () => {
    const name = item.value!.name;
    const to = others.value.find((t) => t.id === toId.value)!.name;
    await api('POST', `/campaigns/${props.campaignId}/characters/${props.characterId}/transfer`, {
      index: index.value, name, quantity: quantity.value, toId: toId.value,
    });
    done.value = `${quantity.value}× ${name} foi para ${to}.`;
    index.value = '';
    quantity.value = 1;
    emit('changed');
  });
</script>

<template>
  <section v-if="inventory.length && others.length" class="transfer">
    <h3>Passar item para outra ficha</h3>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="dirty" class="muted">Salve a ficha antes de passar um item.</p>
    <div v-else class="row wrap">
      <label class="grow">Item
        <select v-model="index" @change="quantity = 1">
          <option value="">Escolher…</option>
          <template v-for="(x, i) in inventory" :key="i">
            <option v-if="x.quantity > 0" :value="i">{{ x.name }} ({{ x.quantity }})</option>
          </template>
        </select>
      </label>
      <label>Quantidade<input v-model.number="quantity" type="number" min="1" :max="item?.quantity ?? 1" /></label>
      <label class="grow">Para
        <select v-model="toId">
          <option value="">Escolher…</option>
          <option v-for="t in others" :key="t.id" :value="t.id">{{ t.name }}{{ t.npc ? ' (NPC)' : '' }}</option>
        </select>
      </label>
      <button type="button" class="ghost" :disabled="busy || !item || !toId || !(quantity >= 1 && quantity <= item.quantity)" @click="send">Passar</button>
    </div>
    <p v-if="done" class="muted" role="status">{{ done }}</p>
  </section>
</template>
