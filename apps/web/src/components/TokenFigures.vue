<script setup lang="ts">
import { MAX_TOKEN_IMAGES, type TokenDto, type TokenStyle } from '@ordem/shared';
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api, upload } from '../api';

const props = defineProps<{ token: TokenDto; busy: boolean }>();
const emit = defineEmits<{ change: [style: TokenStyle]; refresh: []; chosen: [] }>();
const route = useRoute();
const base = computed(() => `/campaigns/${route.params.id}/characters/${props.token.characterId}/token-image`);
const figures = computed(() => props.token.figures ?? []);
const inUse = computed(() => (props.token.style.art === 'figura' ? props.token.style.figure : null));
/** Sem versão enviada em uso, o token é a foto da ficha (solta) ou a moldura escolhida. */
const plain = computed(() => props.token.style.frame === 'auto' && !!props.token.portrait);
const sending = ref(false);
const error = ref('');
async function send(job: () => Promise<unknown>) {
  sending.value = true;
  error.value = '';
  try {
    await job();
    emit('refresh');
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível';
  } finally {
    sending.value = false;
  }
}
/** O nome da versão é o nome do arquivo. */
function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 40);
  void send(() => upload(`${base.value}?name=${encodeURIComponent(name)}`, file)).then(() => (input.value = ''));
}
function use(figure: string | null) {
  emit('change', figure ? { ...props.token.style, art: 'figura', figure } : { ...props.token.style, art: 'retrato' });
  emit('chosen');
}
function remove(id: string, name: string) {
  if (confirm(`Apagar a figura “${name || 'sem nome'}”?`)) void send(() => api('DELETE', `${base.value}/${id}`));
}
</script>

<template>
  <div class="figures">
    <ul>
      <li>
        <button type="button" class="figure-choice" :aria-pressed="!inUse" :disabled="busy || sending" @click="use(null)">
          <img v-if="plain" class="figure-thumb" :src="token.portrait" alt="" referrerpolicy="no-referrer" />
          <span v-else class="figure-thumb ring" aria-hidden="true" />{{ plain ? 'Foto da ficha' : 'Moldura' }}
        </button>
      </li>
      <li v-for="(f, i) in figures" :key="f.id">
        <button type="button" class="figure-choice" :aria-pressed="inUse === f.id" :disabled="busy || sending" @click="use(f.id)">
          <img class="figure-thumb" :src="f.url" alt="" />{{ f.name || `Figura ${i + 1}` }}
        </button>
        <button type="button" class="link" :aria-label="`Apagar ${f.name || 'figura'}`" :disabled="sending" @click="remove(f.id, f.name)">Apagar</button>
      </li>
    </ul>
    <label v-if="figures.length < MAX_TOKEN_IMAGES" class="add-figure">Adicionar imagem (PNG sem fundo)
      <input type="file" accept="image/png,image/webp" aria-label="Enviar figura do token" :disabled="sending" @change="pick" />
    </label>
    <p v-if="sending" class="muted" role="status">Enviando…</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>
