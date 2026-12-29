<script setup lang="ts">
import {
  ATTRIBUTES, compute, parseAttackTest, parseCritical, parseDamage, SKILLS, testPool, type AttributeKey, type DiceTerm,
} from '@ordem/rules';
import type { RollDto, RollInput, SheetData } from '@ordem/shared';
import { computed, ref, watch } from 'vue';
import { api } from '../api';
import { useAction } from '../useAction';
import RollLog from './RollLog.vue';
import RollResult from './RollResult.vue';

const props = defineProps<{
  campaignId: string; characterId: string; sheet: SheetData; version: number;
  threat: boolean; master: boolean; dirty: boolean;
}>();

/** Sempre a ficha salva: é a mesma que o servidor usa para rolar. */
const derived = computed(() => compute(props.sheet.build, props.sheet.gear.inventory));
const { busy, error, run } = useAction();
const last = ref<RollDto | null>(null);
const log = ref<InstanceType<typeof RollLog>>();

const mod = ref(0);
const bonus = ref(0);
const extra = ref('');
const critical = ref(false);
const secret = ref(props.master);
const custom = ref('');
const customLabel = ref('');
const modes = { normal: 'Normal', vantagem: 'Vantagem', desvantagem: 'Desvantagem' } as const;
const rollMode = ref<keyof typeof modes>('normal');

type Choice = RollInput extends infer T ? (T extends RollInput ? Omit<T, 'version' | 'dice' | 'bonus' | 'secret'> : never) : never;
const roll = (choice: Choice) =>
  run(async () => {
    last.value = await api<RollDto>('POST', `/campaigns/${props.campaignId}/characters/${props.characterId}/rolls`, {
      ...choice,
      dice: Math.trunc(Number(mod.value) || 0),
      bonus: Math.trunc(Number(bonus.value) || 0),
      secret: secret.value,
      version: props.version,
    });
    // Atualiza o histórico mesmo se o tempo real estiver reconectando.
    await log.value?.refresh();
  });

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
/** O que será rolado, já com os −O e os dados da situação. */
function pool(attribute: number, penalty: number) {
  const p = testPool(attribute, penalty + (Math.trunc(Number(mod.value)) || 0));
  return `${p.dice}d20${p.takeWorst ? ' (pior)' : ''}`;
}
const attributes = computed(() => (Object.keys(ATTRIBUTES) as AttributeKey[]).map((key) => ({
  key,
  name: ATTRIBUTES[key],
  value: props.sheet.build.attributes[key],
  penalty: key === 'for' || key === 'agi' ? derived.value.armorPenalty : 0,
})));
const skills = computed(() => SKILLS.map((s) => {
  const r = derived.value.skills.find((x) => x.key === s.key)!;
  return {
    ...r,
    name: s.name,
    trained: (props.sheet.build.skills[s.key]?.degree ?? 0) > 0,
    value: props.sheet.build.attributes[s.attribute],
    allowed: r.usable || !!props.sheet.build.free || props.master,
  };
}));
/** Favoritas ficam guardadas neste navegador, uma lista por ficha. */
const storageKey = `favoritas:${props.characterId}`;
function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}
const favorites = ref(load());
watch(favorites, (list) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list));
  } catch {
    // Navegação privada: vale só até fechar a página.
  }
});
const toggleFavorite = (key: string) =>
  (favorites.value = favorites.value.includes(key) ? favorites.value.filter((k) => k !== key) : [...favorites.value, key]);
/** Favoritas primeiro, na ordem da ficha. */
const groups = computed(() => [
  { title: 'Favoritas', list: skills.value.filter((s) => favorites.value.includes(s.key)) },
  { title: 'Perícias', list: skills.value.filter((s) => !favorites.value.includes(s.key)) },
].filter((g) => g.list.length));
const attributeOf = (a: { takeWorst: boolean; dice: number }) => (a.takeWorst ? 0 : a.dice);
const damageText = (d: { count: number; faces: number; flat: number }, times: number) =>
  `${d.count * times}d${d.faces}${d.flat ? signed(d.flat) : ''}`;

const termsText = (terms: DiceTerm[], times: number) =>
  terms.map((t, i) => `${t.sign < 0 ? '−' : i ? '+' : ''}${t.faces ? `${t.count * times}d${t.faces}` : t.flat}`).join('');
/** Ataques escritos à mão que já estão na ficha salva. */
const manual = computed(() => props.sheet.gear.attacks.map((a, index) => ({
  ...a,
  index,
  attack: parseAttackTest(a.test),
  hit: parseDamage(a.damage),
  multiplier: parseCritical(a.critical).multiplier,
})));
</script>

<template>
  <p v-if="dirty" class="notice">Há alterações não salvas. Salve a ficha para elas valerem nas rolagens.</p>

  <div class="roll-stage" aria-live="polite">
    <RollResult v-if="last" :key="last.id" :roll="last" />
    <p v-else class="muted">Escolha o que rolar. O resultado aparece aqui.</p>
  </div>
  <p v-if="error" class="error" role="alert">{{ error }}</p>

  <form class="row wrap quick-roll" @submit.prevent="roll({ kind: 'custom', expression: custom, label: customLabel, mode: rollMode })">
    <label class="grow">Rolagem livre<input v-model="custom" placeholder="ex.: 3d4+10, 1d20-2, 2d6+1d4" maxlength="60" required /></label>
    <label class="grow">Para quê (opcional)<input v-model="customLabel" maxlength="60" /></label>
    <button :disabled="busy">Rolar</button>
  </form>
  <div class="row wrap roll-mode">
    <div class="segmented" role="group" aria-label="Vantagem na rolagem livre">
      <button v-for="(text, key) in modes" :key="key" type="button" :class="{ active: rollMode === key }" :aria-pressed="rollMode === key" @click="rollMode = key">{{ text }}</button>
    </div>
    <span class="muted">{{ rollMode === 'normal' ? 'Rolagem livre simples.' : `Rola duas vezes e vale o ${rollMode === 'vantagem' ? 'maior' : 'menor'} total.` }}</span>
  </div>

  <div class="fields">
    <label>+O / −O nos testes abaixo<input v-model.number="mod" type="number" min="-10" max="10" /></label>
    <label>Bônus no total<input v-model.number="bonus" type="number" /></label>
  </div>
  <label class="check"><input v-model="secret" type="checkbox" />{{ master ? 'Rolagem secreta (só você vê)' : 'Só o mestre vê' }}</label>

  <template v-if="!threat">
    <h3>Atributos</h3>
    <div class="roll-grid">
      <button v-for="a in attributes" :key="a.key" type="button" class="ghost" :disabled="busy" @click="roll({ kind: 'attribute', key: a.key })">
        {{ a.name }} <span class="roll">{{ pool(a.value, a.penalty) }}</span>
      </button>
    </div>

    <template v-for="g in groups" :key="g.title">
      <h3>{{ g.title }}</h3>
      <div class="roll-grid">
        <div v-for="s in g.list" :key="s.key" class="skill-roll" :class="{ trained: s.trained }">
          <button
            type="button" class="ghost" :disabled="busy || !s.allowed"
            :title="s.allowed ? (s.trained ? 'Treinada' : undefined) : 'Só com treinamento'" @click="roll({ kind: 'skill', key: s.key })"
          >
            {{ s.name }} <span class="roll">{{ s.allowed ? `${pool(s.value, s.penalty)} ${signed(s.bonus)}` : 'sem treino' }}</span>
          </button>
          <button
            type="button" class="star" :aria-pressed="favorites.includes(s.key)"
            :aria-label="`Favoritar ${s.name}`" :title="favorites.includes(s.key) ? 'Tirar das favoritas' : 'Favoritar'"
            @click="toggleFavorite(s.key)"
          >{{ favorites.includes(s.key) ? '★' : '☆' }}</button>
        </div>
      </div>
    </template>

  </template>

  <h3>Ataques</h3>
  <p v-if="!manual.length && (threat || !derived.attacks.length)" class="muted">
    {{ threat ? 'Adicione um ataque na aba “Ficha” e salve.' : 'Adicione uma arma ou um ataque em “Combate e itens” e salve a ficha.' }}
  </p>
  <template v-else>
    <div class="fields">
      <label>Dados extras de dano (não multiplicam no crítico)<input v-model="extra" placeholder="ex.: 1d6" maxlength="60" /></label>
    </div>
    <label class="check"><input v-model="critical" type="checkbox" />O ataque foi crítico (multiplica os dados de dano)</label>
    <ul class="list">
      <template v-if="!threat">
        <li v-for="(a, i) in derived.attacks" :key="i" class="attack">
          <span>
            <strong>{{ a.name }}</strong>
            <small class="muted"><br />{{ a.skill }} · crítico {{ a.critical }}<template v-if="a.notes.length"> · {{ a.notes.join(' · ') }}</template></small>
          </span>
          <span class="row wrap">
            <button type="button" :disabled="busy" @click="roll({ kind: 'attack', index: i })">
              Atacar {{ pool(attributeOf(a), a.penalty) }} {{ signed(a.bonus) }}
            </button>
            <button
              v-for="(d, option) in a.damageDice" :key="option" type="button" class="ghost" :disabled="busy"
              @click="roll({ kind: 'damage', index: i, option, critical, extra })"
            >
              Dano {{ damageText(d, critical ? a.multiplier : 1) }}
            </button>
          </span>
        </li>
      </template>
      <li v-for="a in manual" :key="`m${a.index}`" class="attack">
        <span>
          <strong>{{ a.name || 'Ataque' }}</strong>
          <small v-if="a.critical || a.range" class="muted"><br />{{ [a.critical && `crítico ${a.critical}`, a.range].filter(Boolean).join(' · ') }}</small>
          <small v-if="a.description" class="muted pre"><br />{{ a.description }}</small>
        </span>
        <span class="row wrap">
          <button v-if="a.attack" type="button" :disabled="busy" @click="roll({ kind: 'manual-attack', index: a.index })">
            Atacar {{ pool(a.attack.dice, 0) }} {{ signed(a.attack.bonus) }}
          </button>
          <button
            v-if="a.hit" type="button" class="ghost" :disabled="busy"
            @click="roll({ kind: 'manual-damage', index: a.index, critical, extra })"
          >
            Dano {{ termsText(a.hit.terms, critical ? a.multiplier : 1) }}
          </button>
          <span v-if="!a.attack && !a.hit" class="muted">Sem dados para rolar.</span>
        </span>
      </li>
    </ul>
  </template>
  <p v-if="threat && sheet.statblock.attacks" class="pre muted">Ataques anotados: {{ sheet.statblock.attacks }}</p>

  <h3>Histórico da mesa</h3>
  <RollLog ref="log" :campaign-id="campaignId" />
</template>
