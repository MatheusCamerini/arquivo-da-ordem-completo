<script setup lang="ts">
import { CIRCLE_COST, ELEMENTS, PARANORMAL, POWERS, summaryOf, type Derived } from '@ordem/rules';
import type { SheetData } from '@ordem/shared';
import { computed } from 'vue';
import RitualInfo from './RitualInfo.vue';

const props = defineProps<{ sheet: SheetData; derived: Derived; editable: boolean }>();

/** O nome sem os números entre parênteses, para a anotação não se perder quando o NEX sobe. */
const base = (name: string) => name.replace(/ \(.*\)$/, '');
const abilities = computed(() => {
  const list = [
    ...props.derived.features.map((f) => ({ key: base(f.name), title: f.name, from: f.source, page: f.page, text: summaryOf(f.name) })),
    ...props.sheet.build.powers.flatMap((id) => {
      const p = POWERS.find((x) => x.id === id);
      return p ? [{ key: p.name, title: p.name, from: 'Poder de classe', page: p.page, text: summaryOf(p.name) }] : [];
    }),
    ...props.sheet.build.paranormal.flatMap((pick) => {
      const p = PARANORMAL.find((x) => x.id === pick.id);
      const other = POWERS.find((x) => x.id === pick.power);
      return [
        ...(p ? [{ key: p.name, title: p.name, from: 'Poder paranormal', page: p.page, text: p.summary }] : []),
        ...(other ? [{ key: other.name, title: other.name, from: 'Expansão de Conhecimento', page: other.page, text: summaryOf(other.name) }] : []),
      ];
    }),
    ...props.derived.rituals.known.map(({ ritual: r }) => ({
      key: r.name, title: r.name, from: 'Ritual', page: r.page, ritual: r.id,
      text: `${ELEMENTS[r.element]}, ${r.circle}º círculo · ${CIRCLE_COST[r.circle]} PE · execução ${r.execution} · alcance ${r.range}.`,
    })),
  ];
  return list.filter((a, i) => list.findIndex((b) => b.key === a.key) === i);
});

const note = (key: string) => props.sheet.profile.abilityNotes?.[key] ?? '';
function write(key: string, text: string) {
  const notes = (props.sheet.profile.abilityNotes ??= {});
  if (text) notes[key] = text;
  else delete notes[key];
}
</script>

<template>
  <h3 class="first">O que cada habilidade faz</h3>
  <p v-if="!abilities.length" class="muted">Ainda não há habilidades. Elas aparecem aqui conforme você escolhe origem, classe e poderes.</p>
  <template v-else>
    <p class="muted">Toque no nome para abrir. Em caso de dúvida, vale a página indicada do livro.</p>
    <details v-for="a in abilities" :key="a.key" class="ability">
      <summary>
        <strong>{{ a.title }}</strong>
        <span class="muted">{{ a.from }} · p. {{ a.page }}<template v-if="note(a.key)"> · com anotação</template></span>
      </summary>
      <p v-if="a.text">{{ a.text }}</p>
      <RitualInfo v-if="'ritual' in a" :id="a.ritual as string" />
      <label>Sua descrição
        <textarea :value="note(a.key)" rows="3" maxlength="2000" :readonly="!editable"
          placeholder="Como seu personagem usa isso, ou o que combinou com o mestre"
          @input="write(a.key, ($event.target as HTMLTextAreaElement).value)"></textarea>
      </label>
    </details>
  </template>
</template>
