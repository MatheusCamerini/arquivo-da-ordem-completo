<script setup lang="ts">
import { CONDITIONS } from '@ordem/rules';
import { computed, ref } from 'vue';
import { api } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ campaignId: string; characterId: string; active: string[]; editable: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const { busy, error, run } = useAction();
const choice = ref('');
const custom = ref('');
const available = computed(() => CONDITIONS.filter((c) => !props.active.includes(c.name)));
const note = (name: string) => CONDITIONS.find((c) => c.name === name)?.note;

const save = (conditions: string[]) =>
  run(async () => {
    await api('PUT', `/campaigns/${props.campaignId}/characters/${props.characterId}/conditions`, { conditions });
    choice.value = '';
    custom.value = '';
    emit('changed');
  });
const add = () => {
  const name = (choice.value === '*' ? custom.value : choice.value).trim();
  if (name) void save([...props.active, name]);
};
</script>

<template>
  <section class="conditions">
    <h3>Condições</h3>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!active.length" class="muted">Nenhuma.</p>
    <ul v-else class="list">
      <li v-for="c in active" :key="c">
        <span><strong>{{ c }}</strong><template v-if="note(c)"><br /><small class="muted">{{ note(c) }}</small></template></span>
        <button v-if="editable" type="button" class="link" :disabled="busy" :aria-label="`Remover ${c}`" @click="save(active.filter((x) => x !== c))">Remover</button>
      </li>
    </ul>
    <div v-if="editable" class="row wrap">
      <label class="grow">Adicionar condição
        <select v-model="choice">
          <option value="">Escolher…</option>
          <option v-for="c in available" :key="c.name" :value="c.name">{{ c.name }}</option>
          <option value="*">Outra (escrever)</option>
        </select>
      </label>
      <label v-if="choice === '*'">Nome<input v-model="custom" maxlength="40" @keydown.enter.prevent="add" /></label>
      <button type="button" class="ghost" :disabled="busy || !choice || (choice === '*' && !custom.trim())" @click="add">Adicionar</button>
    </div>
  </section>
</template>
