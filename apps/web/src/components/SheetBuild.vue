<script setup lang="ts">
import {
  allows, ATTRIBUTES, CLASSES, ELEMENTS, mandatorySkills, NEX_LEVELS, ORIGINS, SKILLS, TRAILS,
  type AttributeKey, type Derived, type InventoryItem, summaryOf } from '@ordem/rules';
import type { BuildData } from '@ordem/shared';
import { computed } from 'vue';

const props = defineProps<{ build: BuildData; derived: Derived; inventory: InventoryItem[]; strict: boolean; master: boolean }>();
const can = (change: Partial<BuildData>) => !props.strict || allows(props.build, props.inventory, change);
const classTrails = computed(() => TRAILS.filter((t) => t.classId === props.build.classId));
const trails = computed(() => classTrails.value.filter((t) => t.id === props.build.trailId || can({ trailId: t.id })));
const locked = computed(() => (props.build.nex < 10 ? [] : classTrails.value.filter((t) => !trails.value.includes(t))));
const versatile = computed(() => classTrails.value.filter(
  (t) => t.id !== props.build.trailId && (t.id === props.build.versatile || can({ versatile: t.id }))));
const skillName = (key: string) => SKILLS.find((s) => s.key === key)?.name ?? key;
const values = (k: AttributeKey) => [0, 1, 2, 3, 4, 5].filter(
  (v) => v === props.build.attributes[k] || can({ attributes: { ...props.build.attributes, [k]: v } }));
const elements = (['conhecimento', 'energia', 'morte', 'sangue'] as const);

/** Na ficha restrita, trocar classe ou origem troca junto as perícias que elas obrigam. */
let previous = mandatorySkills(props.build);
function retrain() {
  const next = mandatorySkills(props.build);
  if (props.strict) {
    for (const key of previous) {
      const skill = props.build.skills[key];
      if (!next.includes(key) && skill?.degree === 1) delete props.build.skills[key];
    }
    for (const key of next) {
      if (!props.build.skills[key]?.degree) props.build.skills[key] = { degree: 1, bonus: props.build.skills[key]?.bonus ?? 0 };
    }
  }
  previous = next;
}
function changeClass() {
  Object.assign(props.build, { trailId: null, versatile: null, powers: [], paranormal: [], rituals: [] });
  retrain();
}
const cls = computed(() => CLASSES.find((c) => c.id === props.build.classId));
const origin = computed(() => ORIGINS.find((o) => o.id === props.build.originId));
const keys = Object.keys(ATTRIBUTES) as AttributeKey[];
const adjusts = { pv: 'PV máximo', pe: 'PE máximo', san: 'SAN máxima', defense: 'Defesa', movement: 'Deslocamento (m)' } as const;
</script>

<template>
  <div class="fields">
    <label>Classe
      <select v-model="build.classId" @change="changeClass">
        <option :value="null">Escolher…</option>
        <option v-for="c in CLASSES" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </label>
    <label>Origem
      <select v-model="build.originId" @change="retrain">
        <option :value="null">Escolher…</option>
        <option v-for="o in ORIGINS" :key="o.id" :value="o.id">{{ o.name }}</option>
      </select>
    </label>
    <label>Trilha
      <select v-model="build.trailId" :disabled="!build.classId || (!trails.length && !build.trailId)">
        <option :value="null">Nenhuma</option>
        <option v-for="t in trails" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
    </label>
    <label>NEX
      <select v-model.number="build.nex">
        <option v-for="n in NEX_LEVELS" :key="n" :value="n">{{ n }}%</option>
      </select>
    </label>
    <label v-if="!strict || build.nex >= 50 || build.affinity">Afinidade (NEX 50%)
      <select v-model="build.affinity">
        <option value="">Nenhuma</option>
        <option v-for="e in elements" :key="e" :value="e">{{ ELEMENTS[e] }}</option>
      </select>
    </label>
    <label v-if="build.classId && (!strict || build.nex >= 50 || build.versatile)">Versatilidade: trilha
      <select v-model="build.versatile">
        <option :value="null">Usar em um poder de classe</option>
        <option v-for="t in versatile" :key="t.id" :value="t.id">{{ t.name }}: {{ t.abilities[0] }}</option>
      </select>
    </label>
  </div>
  <p v-if="strict && build.classId && build.nex < 10" class="muted">A trilha aparece a partir de NEX 10%.</p>
  <p v-else-if="strict && locked.length" class="muted">
    Fora da lista por falta de treino: {{ locked.map((t) => `${t.name} (${skillName(t.requires ?? '')})`).join(', ') }}.
  </p>
  <p v-if="origin" class="muted">
    {{ origin.name }}: poder “{{ origin.power }}” (livro p. {{ origin.page }}).
  </p>
  <p v-if="cls" class="muted">{{ cls.name }}: {{ cls.proficiencies }} (p. {{ cls.page }}).</p>

  <h3>Atributos</h3>
  <div class="fields five">
    <label v-for="k in keys" :key="k">{{ ATTRIBUTES[k] }}
      <select v-if="strict" v-model.number="build.attributes[k]">
        <option v-for="v in values(k)" :key="v" :value="v">{{ v }}</option>
      </select>
      <input v-else v-model.number="build.attributes[k]" type="number" min="0" max="10" />
    </label>
  </div>

  <h3>Habilidades recebidas</h3>
  <p v-if="!derived.features.length" class="muted">Escolha origem e classe.</p>
  <p v-else class="muted">Toque no nome para ler o que faz.</p>
  <details v-for="f in derived.features" :key="f.source + f.name" class="ability">
    <summary><strong>{{ f.name }}</strong><span class="muted">{{ f.source }} · p. {{ f.page }}</span></summary>
    <p>{{ summaryOf(f.name) }}</p>
  </details>

  <details v-if="!strict || master">
    <summary>Ajustes manuais (itens, rituais, decisão do mestre)</summary>
    <div class="fields five">
      <label v-for="(label, k) in adjusts" :key="k">{{ label }}<input v-model.number="build.adjust[k]" type="number" /></label>
    </div>
  </details>
</template>
