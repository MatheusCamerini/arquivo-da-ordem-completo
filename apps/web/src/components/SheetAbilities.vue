<script setup lang="ts">
import {
  allows, ATTRIBUTES, CIRCLE_COST, ELEMENTS, PARANORMAL, POWERS, RITUALS, SKILLS, summaryOf,
  type AttributeKey, type Derived, type Element, type Form, type InventoryItem, type Power, type Ritual,
} from '@ordem/rules';
import type { BuildData } from '@ordem/shared';
import { computed, ref } from 'vue';
import RitualInfo from './RitualInfo.vue';

const props = defineProps<{ build: BuildData; derived: Derived; inventory: InventoryItem[]; strict: boolean }>();
/** Na ficha restrita, só se oferece o que não quebra nenhuma regra. */
const can = (change: Partial<BuildData>) => !props.strict || allows(props.build, props.inventory, change);

// ---- Poderes de classe ----
const classPowers = computed(() => POWERS.filter((p) => p.classId === props.build.classId));
const count = (id: string) => props.build.powers.filter((x) => x === id).length;
const addable = (id: string) => can({ powers: [...props.build.powers, id] });
const powers = computed(() => classPowers.value.filter((p) => count(p.id) || addable(p.id)));
const add = (id: string) => props.build.powers.push(id);
function removeOne(id: string) {
  const i = props.build.powers.lastIndexOf(id);
  if (i >= 0) props.build.powers.splice(i, 1);
}
const toggle = (id: string) => (count(id) ? removeOne(id) : add(id));
const skill = (k: string) => SKILLS.find((s) => s.key === k)!.name;
function requirement(p: Power) {
  const list = Object.entries(p.attributes ?? {}).map(([k, v]) => `${ATTRIBUTES[k as AttributeKey]} ${v}`);
  list.push(...(p.skills ?? []).map((r) => 'treino em ' + r.split('|').map(skill).join(' ou ')));
  if (p.nex) list.push(`NEX ${p.nex}%`);
  if (p.power) list.push(POWERS.find((x) => x.id === p.power)!.name);
  return list.length ? `Exige ${list.join(', ')} · ` : '';
}

// ---- Poderes paranormais ----
type Pick = BuildData['paranormal'][number];
const elements = ['conhecimento', 'energia', 'morte', 'sangue'] as const;
const info = (id: string) => PARANORMAL.find((p) => p.id === id);
const newParanormal = ref('');
const paranormalOptions = computed(() => PARANORMAL.filter((p) => can({ paranormal: [...props.build.paranormal, { id: p.id }] })));
function addParanormal() {
  if (!newParanormal.value) return;
  props.build.paranormal.push({ id: newParanormal.value });
  newParanormal.value = '';
}
const withPick = (i: number, next: Partial<Pick>) => ({ paranormal: props.build.paranormal.map((p, j) => (j === i ? { ...p, ...next } : p)) });
const elementOptions = (i: number) => elements.filter((e) => props.build.paranormal[i]!.element === e || can(withPick(i, { element: e })));
const learnable = (i: number) => RITUALS.filter(
  (r) => !r.trail && (props.build.paranormal[i]!.ritual === r.id || can(withPick(i, { ritual: r.id }))));
const otherPowers = (i: number) => POWERS.filter(
  (p) => p.classId !== props.build.classId && !p.id.endsWith('.transcender') &&
    (props.build.paranormal[i]!.power === p.id || can(withPick(i, { power: p.id }))));
const className = (p: Power) => p.classId[0]!.toUpperCase() + p.classId.slice(1);

// ---- Rituais ----
const newRitual = ref('');
const ritualOptions = computed(() => {
  const known = new Set(props.derived.rituals.known.map((k) => k.ritual.id));
  return RITUALS.filter((r) => !r.trail && !known.has(r.id) && can({ rituals: [...props.build.rituals, r.id] }));
});
const circles = computed(() => [1, 2, 3, 4]
  .map((c) => ({ circle: c, list: ritualOptions.value.filter((r) => r.circle === c) }))
  .filter((g) => g.list.length));
function addRitual() {
  if (!ritualOptions.value.some((r) => r.id === newRitual.value)) return;
  props.build.rituals.push(newRitual.value);
  newRitual.value = '';
}
function forget(id: string) {
  const i = props.build.rituals.indexOf(id);
  if (i >= 0) return void props.build.rituals.splice(i, 1);
  const pick = props.build.paranormal.find((p) => p.ritual === id);
  if (pick) delete pick.ritual;
}
const removable = (id: string) => props.build.rituals.includes(id) || props.build.paranormal.some((p) => p.ritual === id);
/** Forma avançada: se dá para usar agora e o que ela pede. */
function form(r: Ritual, f: Form) {
  const total = CIRCLE_COST[r.circle]! + f.pe;
  const missing: string[] = [];
  if (f.circle && props.derived.rituals.maxCircle < f.circle) missing.push(`${f.circle}º círculo`);
  if (f.affinity && !(props.build.affinity === r.element && props.build.nex >= 50)) {
    missing.push(`afinidade com ${ELEMENTS[r.element as Element]}`);
  }
  if (total > props.derived.peLimit) missing.push('limite de PE maior');
  return `${total} PE${missing.length ? ` (exige ${missing.join(' e ')})` : ''}`;
}

const types = { habilidade: 'Habilidade', paranormal: 'Poder paranormal', ritual: 'Ritual', extra: 'Extra' };
const typesFor = (current: string) => Object.entries(types).filter(
  ([k]) => !props.strict || k === current || k === 'habilidade' || k === 'extra');
</script>

<template>
  <h3>Poderes de classe</h3>
  <p v-if="!build.classId" class="muted">Escolha a classe primeiro.</p>
  <p v-else-if="strict && !powers.length" class="muted">Nenhum poder disponível agora. O primeiro é em NEX 15%.</p>
  <p v-else-if="strict && powers.length < classPowers.length" class="muted">
    {{ classPowers.length - powers.length }} poder(es) fora da lista por falta de vaga ou de pré-requisito.
  </p>
  <ul class="list">
    <li v-for="p in powers" :key="p.id">
      <span>{{ p.name }}<br /><small class="muted">{{ summaryOf(p.name) }}<br />{{ requirement(p) }}p. {{ p.page }}</small></span>
      <span v-if="p.repeatable" class="row">
        <button type="button" class="ghost" :disabled="!count(p.id)" :aria-label="`Remover ${p.name}`" @click="removeOne(p.id)">−</button>
        {{ count(p.id) }}
        <button v-if="addable(p.id)" type="button" class="ghost" :aria-label="`Adicionar ${p.name}`" @click="add(p.id)">+</button>
      </span>
      <input v-else type="checkbox" :checked="count(p.id) > 0" :aria-label="p.name" @change="toggle(p.id)" />
    </li>
  </ul>

  <h3>Poderes paranormais</h3>
  <p v-if="!derived.paranormalSlots && strict && !build.paranormal.length" class="muted">
    Escolha o poder de classe Transcender para receber um.
  </p>
  <p v-else class="muted">{{ build.paranormal.length }} de {{ derived.paranormalSlots }} (um por Transcender).</p>
  <div v-for="(pick, i) in build.paranormal" :key="i" class="entry">
    <p class="info">
      <strong>{{ info(pick.id)?.name ?? pick.id }}</strong>
      <small class="muted"><br />{{ info(pick.id)?.summary }} p. {{ info(pick.id)?.page }}<template v-if="info(pick.id)?.affinity"><br />Com afinidade, na segunda escolha: {{ info(pick.id)!.affinity }}</template></small>
    </p>
    <label v-if="pick.id === 'resistir-elemento'">Elemento
      <select v-model="pick.element">
        <option v-for="e in elementOptions(i)" :key="e" :value="e">{{ ELEMENTS[e] }}</option>
      </select>
    </label>
    <label v-if="pick.id === 'aprender-ritual'">Ritual aprendido
      <select v-model="pick.ritual">
        <option v-for="r in learnable(i)" :key="r.id" :value="r.id">{{ r.circle }}º · {{ r.name }}</option>
      </select>
    </label>
    <label v-if="pick.id === 'expansao-conhecimento'">Poder de outra classe
      <select v-model="pick.power">
        <option v-for="p in otherPowers(i)" :key="p.id" :value="p.id">{{ p.name }} ({{ className(p) }})</option>
      </select>
    </label>
    <button type="button" class="link" @click="build.paranormal.splice(i, 1)">Remover</button>
  </div>
  <div v-if="paranormalOptions.length" class="row wrap">
    <label class="grow">Novo poder paranormal
      <select v-model="newParanormal">
        <option value="">Escolher…</option>
        <option v-for="p in paranormalOptions" :key="p.id" :value="p.id">{{ p.name }}{{ p.element ? ` (${ELEMENTS[p.element]})` : '' }}</option>
      </select>
    </label>
    <button type="button" class="ghost" :disabled="!newParanormal" @click="addParanormal">Adicionar poder</button>
  </div>

  <h3>Rituais</h3>
  <p v-if="derived.rituals.known.length || derived.rituals.slots" class="muted">
    DT {{ derived.rituals.dc }} · limite de {{ derived.peLimit }} PE por turno.
    <template v-if="derived.rituals.slots">Vagas de classe: {{ derived.rituals.slots }}.</template>
  </p>
  <p v-else class="muted">Só o Ocultista aprende rituais pela classe. Os demais usam o poder paranormal Aprender Ritual.</p>
  <ul class="list">
    <li v-for="{ ritual: r, source } in derived.rituals.known" :key="r.id + source">
      <span>
        <strong>{{ r.name }}</strong>
        <small class="muted">
          <br />{{ ELEMENTS[r.element] }} {{ r.circle }} · {{ CIRCLE_COST[r.circle] }} PE · {{ r.execution }} · {{ r.range }} · p. {{ r.page }} · {{ source }}
          <template v-if="r.discente"><br />Discente: {{ form(r, r.discente) }}</template>
          <template v-if="r.verdadeiro"><br />Verdadeiro: {{ form(r, r.verdadeiro) }}</template>
        </small>
        <details class="more"><summary>O que faz</summary><RitualInfo :id="r.id" /></details>
      </span>
      <button v-if="removable(r.id)" type="button" class="link" :aria-label="`Esquecer ${r.name}`" @click="forget(r.id)">Remover</button>
    </li>
  </ul>
  <details v-if="newRitual" class="more" open><summary>O que faz o ritual escolhido</summary><RitualInfo :id="newRitual" /></details>
  <div v-if="circles.length" class="row wrap">
    <label class="grow">Aprender ritual de classe
      <select v-model="newRitual">
        <option value="">Escolher…</option>
        <optgroup v-for="g in circles" :key="g.circle" :label="`${g.circle}º círculo`">
          <option v-for="r in g.list" :key="r.id" :value="r.id">{{ r.name }} ({{ ELEMENTS[r.element] }})</option>
        </optgroup>
      </select>
    </label>
    <button type="button" class="ghost" :disabled="!newRitual" @click="addRitual">Aprender</button>
  </div>

  <h3>Outras anotações de habilidades</h3>
  <p class="muted">Texto livre, sem efeito nos cálculos.</p>
  <div v-for="(a, i) in build.abilities" :key="i" class="entry">
    <select v-model="a.type" aria-label="Tipo">
      <option v-for="[k, label] in typesFor(a.type)" :key="k" :value="k">{{ label }}</option>
    </select>
    <input v-model="a.name" placeholder="Nome" aria-label="Nome da habilidade" maxlength="120" />
    <textarea v-model="a.description" placeholder="Descrição" aria-label="Descrição" rows="2"></textarea>
    <button type="button" class="link" @click="build.abilities.splice(i, 1)">Remover</button>
  </div>
  <button type="button" class="ghost" @click="build.abilities.push({ type: 'habilidade', name: '', description: '' })">Adicionar anotação</button>
</template>
