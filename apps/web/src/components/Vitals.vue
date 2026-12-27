<script setup lang="ts">
import type { Vital } from '@ordem/shared';
import { ref } from 'vue';

const props = defineProps<{ label: string; vital: Vital; disabled: boolean }>();
const emit = defineEmits<{ delta: [number]; temp: [number] }>();
const amount = ref(1);
const apply = (sign: number) => {
  const n = Math.abs(Math.trunc(amount.value || 0));
  if (n) emit('delta', sign * n);
};
const setTemp = (e: Event) => emit('temp', Math.max(0, Math.trunc(Number((e.target as HTMLInputElement).value) || 0)));
const percent = () => (props.vital.max ? Math.min(100, (props.vital.current / props.vital.max) * 100) : 0);
</script>

<template>
  <div class="vital" :class="label.toLowerCase()" role="group" :aria-label="label">
    <div class="row between">
      <strong>{{ label }}</strong>
      <span class="big">{{ vital.current }}<span class="muted">/{{ vital.max }}</span></span>
    </div>
    <div class="bar"><span :style="{ width: percent() + '%' }"></span></div>
    <div class="row controls">
      <button class="ghost" :disabled="disabled" :aria-label="`Reduzir ${label}`" @click="apply(-1)">−</button>
      <input v-model.number="amount" type="number" min="1" :disabled="disabled" :aria-label="`Quantidade de ${label}`" />
      <button class="ghost" :disabled="disabled" :aria-label="`Recuperar ${label}`" @click="apply(1)">+</button>
      <label class="check">Temp.<input type="number" min="0" :value="vital.temp" :disabled="disabled" @change="setTemp" /></label>
    </div>
  </div>
</template>
