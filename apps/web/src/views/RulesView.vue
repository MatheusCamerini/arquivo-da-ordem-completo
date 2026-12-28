<script setup lang="ts">
import { reference } from '@ordem/rules';
import { ServerEvents, type CampaignDto, type CampaignRuleDto } from '@ordem/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, ApiError } from '../api';
import { getSocket } from '../socket';
import { useAction } from '../useAction';

const props = defineProps<{ id: string }>();
const router = useRouter();
const { busy, error, run } = useAction();
const master = ref(false);
const house = ref<CampaignRuleDto[] | null>(null);
let latest = 0;

async function refresh() {
  const request = ++latest;
  try {
    const [campaign, rules] = await Promise.all([
      api<CampaignDto>('GET', `/campaigns/${props.id}`),
      api<CampaignRuleDto[]>('GET', `/campaigns/${props.id}/rules`),
    ]);
    if (request !== latest) return;
    master.value = campaign.role === 'MASTER';
    house.value = rules;
    error.value = '';
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return void router.push('/');
    error.value = e instanceof Error ? e.message : 'Não foi possível carregar';
  }
}
const socket = getSocket();
const onChange = (e: { campaignId: string }) => e.campaignId === props.id && void refresh();
const listeners = [
  ['connect', refresh],
  [ServerEvents.campaignChanged, onChange],
  [ServerEvents.accessRevoked, onChange],
] as const;
onMounted(() => {
  for (const [event, fn] of listeners) socket.on(event, fn);
  void refresh();
});
onUnmounted(() => {
  for (const [event, fn] of listeners) socket.off(event, fn);
});

// ---- Busca ----
const query = ref('');
const category = ref('');
/** Ignora maiúsculas e acentos: "pericia" encontra "Perícia". */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const matches = (title: string, text: string) => plain(`${title} ${text}`).includes(plain(query.value.trim()));

const book = reference();
const categories = [...new Set(book.map((r) => r.category))];
const houseShown = computed(() =>
  category.value && category.value !== 'mesa' ? [] : (house.value ?? []).filter((r) => matches(r.title, r.body)));
const bookShown = computed(() => book.filter((r) => (!category.value || r.category === category.value) && matches(r.title, r.text)));
const groups = computed(() => categories
  .map((name) => ({ name, list: bookShown.value.filter((r) => r.category === name) }))
  .filter((g) => g.list.length));
const open = computed(() => query.value.trim().length >= 2);

// ---- Regras da mesa ----
const empty = () => ({ title: '', body: '', visible: true });
const form = ref(empty());
const editing = ref<string | null>(null);
function edit(rule: CampaignRuleDto) {
  editing.value = rule.id;
  form.value = { title: rule.title, body: rule.body, visible: rule.visible };
  document.querySelector('.rule-form')?.scrollIntoView({ block: 'center' });
}
function cancel() {
  editing.value = null;
  form.value = empty();
}
const save = () =>
  run(async () => {
    const url = `/campaigns/${props.id}/rules`;
    await (editing.value ? api('PUT', `${url}/${editing.value}`, form.value) : api('POST', url, form.value));
    cancel();
    await refresh();
  });
const remove = (rule: CampaignRuleDto) =>
  run(async () => {
    if (!confirm(`Excluir a regra "${rule.title}"?`)) return;
    await api('DELETE', `/campaigns/${props.id}/rules/${rule.id}`);
    if (editing.value === rule.id) cancel();
    await refresh();
  });
</script>

<template>
  <p><RouterLink :to="`/campanhas/${id}`">Voltar à campanha</RouterLink></p>
  <h1>Regras</h1>
  <p v-if="error" class="error" role="alert">{{ error }} <button class="link" @click="refresh">Recarregar</button></p>

  <div class="row wrap search">
    <label class="grow">Procurar no título ou no texto
      <input v-model="query" type="search" placeholder="ex.: esquiva, sanidade, faca" autocomplete="off" />
    </label>
    <label>Assunto
      <select v-model="category">
        <option value="">Todos</option>
        <option value="mesa">Regras da mesa</option>
        <option v-for="c in categories" :key="c" :value="c">{{ c }}</option>
      </select>
    </label>
  </div>
  <p class="muted" role="status">{{ houseShown.length + bookShown.length }} resultado(s)</p>

  <section v-if="!category || category === 'mesa'" class="panel block">
    <h2>Regras da mesa</h2>
    <p v-if="!house" class="muted">Carregando…</p>
    <p v-else-if="!house.length" class="muted">{{ master ? 'Escreva abaixo os combinados do seu grupo.' : 'O mestre ainda não publicou regras da mesa.' }}</p>
    <p v-else-if="!houseShown.length" class="muted">Nenhuma regra da mesa combina com a busca.</p>
    <article v-for="r in houseShown" :key="r.id" class="house-rule">
      <div class="row between">
        <strong>{{ r.title }}</strong>
        <span v-if="master" class="row">
          <span v-if="!r.visible" class="tag">Só o mestre vê</span>
          <button type="button" class="link" :aria-label="`Editar ${r.title}`" @click="edit(r)">Editar</button>
          <button type="button" class="link" :aria-label="`Excluir ${r.title}`" :disabled="busy" @click="remove(r)">Excluir</button>
        </span>
      </div>
      <p class="pre">{{ r.body }}</p>
    </article>
    <form v-if="master" class="rule-form" @submit.prevent="save">
      <h3>{{ editing ? 'Editar regra' : 'Nova regra' }}</h3>
      <label>Título<input v-model="form.title" required maxlength="120" /></label>
      <label>Texto<textarea v-model="form.body" required rows="4" maxlength="5000"></textarea></label>
      <label class="check"><input v-model="form.visible" type="checkbox" />Os jogadores podem ler</label>
      <div class="row">
        <button :disabled="busy">{{ editing ? 'Salvar regra' : 'Publicar regra' }}</button>
        <button v-if="editing" type="button" class="ghost" @click="cancel">Cancelar</button>
      </div>
    </form>
  </section>

  <section v-if="groups.length" class="panel">
    <template v-for="g in groups" :key="g.name">
      <h3>{{ g.name }} <span class="muted">({{ g.list.length }})</span></h3>
      <details v-for="r in g.list" :key="r.title + r.text" class="ability" :open="open">
        <summary><strong>{{ r.title }}</strong><span v-if="r.page" class="muted">p. {{ r.page }}</span></summary>
        <p>{{ r.text }}</p>
      </details>
    </template>
  </section>
</template>
