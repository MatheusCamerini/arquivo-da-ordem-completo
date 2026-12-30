<script setup lang="ts">
import { tokenSizes, type TokenDto, type TokenStyle } from '@ordem/shared';
import { ref, watch } from 'vue';

const props = defineProps<{ token: TokenDto; busy: boolean }>();
const emit = defineEmits<{ change: [style: TokenStyle] }>();
const names = { minimo: 'Mínimo', mini: 'Muito pequeno', pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande', enorme: 'Enorme', gigante: 'Gigante' };
/** O nome acompanha o arrasto; só grava ao soltar. */
const step = ref(0);
watch(() => props.token.style.size, (size) => (step.value = tokenSizes.indexOf(size)), { immediate: true });
const save = () => emit('change', { ...props.token.style, size: tokenSizes[step.value]! });
</script>

<template>
  <label class="token-size">Tamanho: {{ names[tokenSizes[step]!] }}
    <input v-model.number="step" type="range" min="0" :max="tokenSizes.length - 1" step="1" :disabled="busy" aria-label="Tamanho do token" :aria-valuetext="names[tokenSizes[step]!]" @change="save" />
  </label>
</template>
