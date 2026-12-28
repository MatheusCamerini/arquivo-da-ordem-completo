<script setup lang="ts">
import { allows, ATTRIBUTES, DEGREE_BONUS, DEGREE_NAMES, mandatorySkills, SKILLS, testPool, type Derived, type InventoryItem } from '@ordem/rules';
import type { BuildData } from '@ordem/shared';
import { computed } from 'vue';

const props = defineProps<{ build: BuildData; derived: Derived; inventory: InventoryItem[]; strict: boolean; master: boolean }>();
const mandatory = computed(() => mandatorySkills(props.build));
const degree = (key: string) => props.build.skills[key]?.degree ?? 0;
const trained = computed(() => SKILLS.filter((s) => degree(s.key) > 0).length);
/** Na ficha restrita, só aparecem os graus que as regras permitem agora. */
function degrees(key: string) {
  return [0, 1, 2, 3].filter((i) => {
    if (!props.strict || i === degree(key)) return true;
    if (i === 0 && mandatory.value.includes(key)) return false;
    const skills = { ...props.build.skills, [key]: { degree: i, bonus: props.build.skills[key]?.bonus ?? 0 } };
    return allows(props.build, props.inventory, { skills });
  });
}
const result = (key: string) => props.derived.skills.find((s) => s.key === key)!;
function set(key: string, field: 'degree' | 'bonus', event: Event) {
  const value = Math.trunc(Number((event.target as HTMLInputElement).value) || 0);
  const next = { ...(props.build.skills[key] ?? { degree: 0, bonus: 0 }) };
  next[field] = value;
  if (next.degree || next.bonus) props.build.skills[key] = next;
  else delete props.build.skills[key];
}
const roll = (key: string) => {
  const r = result(key);
  const pool = testPool(r.takeWorst ? 0 : r.dice, r.penalty);
  const dice = `${pool.dice}d20${pool.takeWorst ? ' (pior)' : ''}`;
  return `${dice}${r.bonus >= 0 ? ' +' : ' '}${r.bonus}`;
};
</script>

<template>
  <p class="muted">
    * só treinada · C: sofre penalidade de carga · K: exige kit (sem ele, −5). Carga e kit não são aplicados sozinhos; use “outros”.
  </p>
  <p class="muted">
    {{ trained }} perícia(s) treinada(s).
    <template v-if="strict">Ficha restrita: quando as vagas acabam, os outros graus somem da lista.</template>
  </p>
  <ul class="list skills">
    <li v-for="s in SKILLS" :key="s.key" :class="{ trained: degree(s.key) > 0 }">
      <span class="name">
        {{ s.name }}{{ s.trainedOnly ? '*' : '' }}
        <span v-if="degree(s.key)" class="badge">{{ DEGREE_NAMES[degree(s.key)] }}</span>
        <small class="muted">{{ ATTRIBUTES[s.attribute].slice(0, 3) }}{{ s.loadPenalty ? ' · C' : '' }}{{ s.kit ? ' · K' : '' }}</small>
      </span>
      <select :value="build.skills[s.key]?.degree ?? 0" :aria-label="`Treino em ${s.name}`" @change="set(s.key, 'degree', $event)">
        <option v-for="i in degrees(s.key)" :key="i" :value="i">{{ DEGREE_NAMES[i] }} (+{{ DEGREE_BONUS[i] }})</option>
      </select>
      <input type="number" :value="build.skills[s.key]?.bonus ?? 0" :aria-label="`Outros bônus em ${s.name}`" title="Outros bônus" :disabled="strict && !master" @change="set(s.key, 'bonus', $event)" />
      <span class="roll" :class="{ muted: !result(s.key).usable }">{{ result(s.key).usable ? roll(s.key) : '—' }}</span>
    </li>
  </ul>
</template>
