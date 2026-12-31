<script setup lang="ts">
import { MAX_TOKEN_SIZE, MIN_TOKEN_SIZE, type TokenDto, type TokenStyle } from '@ordem/shared';
import { ref, watch } from 'vue';

const props = defineProps<{ token: TokenDto; busy: boolean }>();
const emit = defineEmits<{ change: [style: TokenStyle] }>();
const size = ref(100);
watch(() => props.token.style.size, (value) => (size.value = value), { immediate: true });
const clamp = (value: number) => Math.min(MAX_TOKEN_SIZE, Math.max(MIN_TOKEN_SIZE, Math.round(value * 10) / 10 || 100));
/** O token no mapa acompanha o arrasto; só grava ao soltar. */
function preview() {
  props.token.style.size = clamp(size.value);
}
function save(value: number) {
  size.value = clamp(value);
  emit('change', { ...props.token.style, size: size.value });
}
</script>

<template>
  <div class="token-size">
    <span>Tamanho</span>
    <input v-model.number="size" type="range" :min="MIN_TOKEN_SIZE" :max="MAX_TOKEN_SIZE" step="0.1" :disabled="busy" aria-label="Tamanho do token" :aria-valuetext="`${size}%`" @input="preview" @change="save(size)" />
    <label class="percent">
      <input type="number" step="0.1" :min="MIN_TOKEN_SIZE" :max="MAX_TOKEN_SIZE" :value="size" :disabled="busy" aria-label="Tamanho em porcentagem" @change="save(Number(($event.target as HTMLInputElement).value))" />%
    </label>
  </div>
</template>
