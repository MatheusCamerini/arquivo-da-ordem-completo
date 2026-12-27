<script setup lang="ts">
import { ATTRIBUTES, compute, SKILLS, testPool, type AttributeKey } from '@ordem/rules';
import type { RollDto, RollInput, SheetData } from '@ordem/shared';
import { computed, ref } from 'vue';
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
    value: props.sheet.build.attributes[s.attribute],
    allowed: r.usable || !!props.sheet.build.free || props.master,
  };
}));
const attributeOf = (a: { takeWorst: boolean; dice: number }) => (a.takeWorst ? 0 : a.dice);
const damageText = (d: { count: number; faces: number; flat: number }, times: number) =>
  `${d.count * times}d${d.faces}${d.flat ? signed(d.flat) : ''}`;
</script>

<template>
  <p v-if="dirty" class="notice">Há alterações não salvas. Salve a ficha para elas valerem nas rolagens.</p>

  <div class="roll-stage" aria-live="polite">
    <RollResult v-if="last" :key="last.id" :roll="last" />
    <p v-else class="muted">Escolha o que rolar. O resultado aparece aqui.</p>
  </div>
  <p v-if="error" class="error" role="alert">{{ error }}</p>

  <div class="fields">
    <label>Dados a mais ou a menos (+O / −O)<input v-model.number="mod" type="number" min="-10" max="10" /></label>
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

    <h3>Perícias</h3>
    <div class="roll-grid">
      <button
        v-for="s in skills" :key="s.key" type="button" class="ghost" :disabled="busy || !s.allowed"
        :title="s.allowed ? undefined : 'Só com treinamento'" @click="roll({ kind: 'skill', key: s.key })"
      >
        {{ s.name }} <span class="roll">{{ s.allowed ? `${pool(s.value, s.penalty)} ${signed(s.bonus)}` : 'sem treino' }}</span>
      </button>
    </div>

    <h3>Ataques</h3>
    <p v-if="!derived.attacks.length" class="muted">Adicione uma arma do livro em “Combate e itens” e salve a ficha.</p>
    <template v-else>
      <div class="fields">
        <label>Dados extras de dano (não multiplicam no crítico)<input v-model="extra" placeholder="ex.: 1d6" maxlength="60" /></label>
      </div>
      <label class="check"><input v-model="critical" type="checkbox" />O ataque foi crítico (multiplica os dados da arma)</label>
      <ul class="list">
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
      </ul>
    </template>
  </template>
  <p v-else-if="sheet.statblock.attacks" class="pre muted">Ataques anotados: {{ sheet.statblock.attacks }}</p>

  <h3>Rolagem livre</h3>
  <form class="row wrap" @submit.prevent="roll({ kind: 'custom', expression: custom, label: customLabel })">
    <label class="grow">Dados<input v-model="custom" placeholder="ex.: 2d6+3" maxlength="60" required /></label>
    <label class="grow">Para quê (opcional)<input v-model="customLabel" maxlength="60" /></label>
    <button :disabled="busy">Rolar</button>
  </form>

  <h3>Histórico da mesa</h3>
  <RollLog ref="log" :campaign-id="campaignId" />
</template>
