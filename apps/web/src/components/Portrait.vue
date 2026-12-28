<script setup lang="ts">
import { ref, watch } from 'vue';
import { api, upload } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ base: string; src?: string; name: string; editable: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, run } = useAction();
const link = ref('');
const broken = ref(false);
watch(() => props.src, () => (broken.value = false));

const change = (action: () => Promise<unknown>) =>
  run(async () => {
    await action();
    link.value = '';
    emit('changed');
  });
function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void change(() => upload(`${props.base}/image`, file));
}
</script>

<template>
  <div class="portrait-block">
    <img v-if="src && !broken" class="portrait" :src="src" :alt="`Imagem de ${name}`" referrerpolicy="no-referrer" @error="broken = true" />
    <p v-else-if="broken" class="muted">A imagem não abriu. Se for um link, confira se ele aponta direto para o arquivo.</p>
    <details v-if="editable">
      <summary>{{ src ? 'Trocar imagem' : 'Adicionar imagem do personagem' }}</summary>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <label>Enviar arquivo (JPG, PNG ou WebP, até 5 MB)
        <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="pick" />
      </label>
      <form class="row wrap" @submit.prevent="change(() => api('PUT', `${base}/image-link`, { url: link }))">
        <label class="grow">Ou usar um link<input v-model="link" type="url" placeholder="https://…" maxlength="500" required /></label>
        <button class="ghost" :disabled="busy">Usar link</button>
      </form>
      <button v-if="src" type="button" class="link" :disabled="busy" @click="change(() => api('DELETE', `${base}/image`))">Remover imagem</button>
    </details>
  </div>
</template>
