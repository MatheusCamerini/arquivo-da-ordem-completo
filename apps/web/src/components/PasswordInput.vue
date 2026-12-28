<script setup lang="ts">
import { ref } from 'vue';

// Os atributos (required, minlength, autocomplete…) vão para o <input>.
defineOptions({ inheritAttrs: false });
const model = defineModel<string>({ required: true });
const show = ref(false);
</script>

<template>
  <span class="password">
    <input v-model="model" v-bind="$attrs" :type="show ? 'text' : 'password'" autocapitalize="off" spellcheck="false" />
    <button type="button" :aria-label="show ? 'Ocultar senha' : 'Mostrar senha'" :aria-pressed="show" @click="show = !show">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        <path v-if="show" d="M4 20L20 4" />
      </svg>
    </button>
  </span>
</template>
