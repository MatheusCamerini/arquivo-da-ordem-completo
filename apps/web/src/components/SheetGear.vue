<script setup lang="ts">
import { allows, CATALOG, KIND_NAMES, MODS, RANK_NAMES, testPool, type Derived } from '@ordem/rules';
import type { BuildData, Gear } from '@ordem/shared';
import { computed, ref } from 'vue';

const props = defineProps<{ gear: Gear; derived: Derived; build: BuildData; strict: boolean }>();
type Item = Gear['inventory'][number];
const choice = ref('');

const base = (item: Item) => CATALOG.find((c) => c.id === item.catalogId);
const mods = (item: Item) => (base(item) ? MODS.filter((m) => m.fits(base(item)!)) : []);
const fits = (inventory: Item[]) => !props.strict || allows(props.build, props.gear.inventory, {}, inventory);
const replaced = (item: Item, next: Partial<Item>) => props.gear.inventory.map((x) => (x === item ? { ...x, ...next } : x));
const visibleMods = (item: Item) =>
  mods(item).filter((m) => item.mods.includes(m.id) || fits(replaced(item, { mods: [...item.mods, m.id] })));
const ranks = (item: Item) =>
  [0, 1, 2, 3, 4].filter((rank) => rank === item.rank || fits(replaced(item, { rank })));
/** Guarda o último valor aceito para desfazer quantidade ou espaços acima do limite. */
const last = new WeakMap<Item, Partial<Item>>();
const remember = (item: Item) => last.set(item, { quantity: item.quantity, spaces: item.spaces });
const refused = ref('');
function check(item: Item, field: 'quantity' | 'spaces') {
  const old = last.get(item)?.[field] ?? 0;
  const value = item[field];
  item[field] = old;
  if (fits(replaced(item, { [field]: value }))) {
    item[field] = value;
    refused.value = '';
  } else refused.value = `${item.name || 'Item'}: passaria do limite de carga ou de categoria.`;
}
function toggleMod(item: Item, id: string) {
  const i = item.mods.indexOf(id);
  if (i < 0) item.mods.push(id);
  else item.mods.splice(i, 1);
}
const entry = (id: string): Item => {
  const c = CATALOG.find((x) => x.id === id);
  return {
    category: c?.kind ?? 'geral', catalogId: c?.id ?? null, name: c?.name ?? '', quantity: 1,
    spaces: c ? c.spaces : 1, rank: c?.rank ?? 0, mods: [], equipped: false, favorite: false, discount: false, notes: '',
  };
};
const offered = computed(() => CATALOG.filter((c) => fits([...props.gear.inventory, entry(c.id)])));
const hidden = computed(() => CATALOG.length - offered.value.length);
const customFits = computed(() => fits([...props.gear.inventory, entry('')]));
function add() {
  if (!choice.value && !customFits.value) return void (refused.value = 'Sem espaço para mais um item.');
  if (choice.value && !offered.value.some((c) => c.id === choice.value)) return;
  props.gear.inventory.push(entry(choice.value));
  choice.value = '';
  refused.value = '';
}
/** Dados do ataque já com os −O. */
function attackPool(a: Derived['attacks'][number]) {
  const p = testPool(a.takeWorst ? 0 : a.dice, a.penalty);
  return `${p.dice}d20${p.takeWorst ? ' (pior)' : ''}`;
}
const attackFields = { name: 'Ataque', test: 'Teste', damage: 'Dano', critical: 'Crítico', range: 'Alcance' } as const;
</script>

<template>
  <h3>Ataques das armas</h3>
  <p v-if="!derived.attacks.length" class="muted">Adicione uma arma ao inventário para o ataque aparecer aqui.</p>
  <ul v-else class="list">
    <li v-for="(a, i) in derived.attacks" :key="i">
      <span>
        <strong>{{ a.name }}</strong>
        <small v-if="a.notes.length" class="muted"><br />{{ a.notes.join(' · ') }}</small>
      </span>
      <span class="roll">
        {{ a.skill }} {{ attackPool(a) }}{{ a.bonus >= 0 ? '+' : '' }}{{ a.bonus }}<br />
        {{ a.damage }} {{ a.type }} · {{ a.critical }} · {{ a.range }}
      </span>
    </li>
  </ul>

  <h3>Inventário</h3>
  <p class="muted">
    Carga {{ derived.load.used }}/{{ derived.load.capacity }} (máximo {{ derived.load.max }}).
    {{ derived.patent.name }}:
    <template v-for="(limit, i) in derived.patent.limits" :key="i">
      cat. {{ RANK_NAMES[i + 1] }} {{ derived.patent.used[i] }}/{{ limit }}{{ i < 3 ? ' · ' : '' }}
    </template>
  </p>
  <div v-for="(item, i) in gear.inventory" :key="i" class="entry">
    <input v-model="item.name" placeholder="Nome do item" aria-label="Nome do item" maxlength="120" />
    <label>Qtd.<input v-model.number="item.quantity" type="number" min="0" @focus="remember(item)" @change="check(item, 'quantity'); remember(item)" /></label>
    <template v-if="!base(item)">
      <label>Espaços<input v-model.number="item.spaces" type="number" min="0" step="0.5" @focus="remember(item)" @change="check(item, 'spaces'); remember(item)" /></label>
      <label>Categoria
        <select v-model.number="item.rank"><option v-for="r in ranks(item)" :key="r" :value="r">{{ RANK_NAMES[r] }}</option></select>
      </label>
    </template>
    <p class="muted info">
      {{ base(item) ? base(item)!.name + ' (p. ' + base(item)!.page + ')' : 'Item próprio' }} · categoria
      {{ RANK_NAMES[derived.items[i]?.rank ?? 0] ?? 'acima de IV' }} · {{ derived.items[i]?.spaces }} espaço(s)
    </p>
    <div class="row wrap info">
      <label v-if="base(item)?.protection && (item.equipped || fits(replaced(item, { equipped: true })))" class="check"><input v-model="item.equipped" type="checkbox" />Vestida ou empunhada</label>
      <label v-if="base(item)?.weapon" class="check"><input v-model="item.favorite" type="checkbox" />Favorita ou ferramenta</label>
      <label v-else class="check"><input v-model="item.discount" type="checkbox" />Item de Ferramenta Favorita / Mochila</label>
    </div>
    <details v-if="visibleMods(item).length" class="info">
      <summary>Modificações ({{ item.mods.length }})</summary>
      <div class="row wrap">
        <label v-for="m in visibleMods(item)" :key="m.id" class="check">
          <input type="checkbox" :checked="item.mods.includes(m.id)" @change="toggleMod(item, m.id)" />{{ m.name }}
        </label>
      </div>
    </details>
    <input v-model="item.notes" class="info" placeholder="Observações (ex.: perícia do utensílio, elemento)" aria-label="Observações" maxlength="500" />
    <button type="button" class="link" @click="gear.inventory.splice(i, 1)">Remover</button>
  </div>
  <div class="row wrap">
    <label class="grow">Item do livro
      <select v-model="choice">
        <option value="">Item próprio (fora do catálogo)</option>
        <optgroup v-for="(label, kind) in KIND_NAMES" :key="kind" :label="label">
          <option v-for="c in offered.filter((x) => x.kind === kind)" :key="c.id" :value="c.id">{{ c.name }}</option>
        </optgroup>
      </select>
    </label>
    <button type="button" class="ghost" @click="add">Adicionar item</button>
  </div>
  <p v-if="refused" class="error" role="alert">{{ refused }}</p>
  <p v-if="strict && hidden" class="muted">{{ hidden }} item(ns) fora da lista por passarem da patente ou da carga.</p>
  <p class="muted">Bônus de utensílio e vestimenta em perícias vão em “outros”, na aba Perícias.</p>

  <h3>Outras proteções e resistências</h3>
  <div class="fields">
    <label>Proteções (anotação)<input v-model="gear.protections" maxlength="300" /></label>
    <label>Resistências (anotação)<input v-model="gear.resistances" maxlength="300" /></label>
  </div>

  <h3>Ataques anotados à mão</h3>
  <div v-for="(a, i) in gear.attacks" :key="i" class="entry">
    <input v-for="(label, k) in attackFields" :key="k" v-model="a[k]" :placeholder="label" :aria-label="label" />
    <button type="button" class="link" @click="gear.attacks.splice(i, 1)">Remover</button>
  </div>
  <button type="button" class="ghost" @click="gear.attacks.push({ name: '', test: '', damage: '', critical: '', range: '' })">Adicionar ataque</button>
</template>
