<script setup lang="ts">
import type { TokenDto } from '@ordem/shared';
import { ref } from 'vue';
import TokenFace from './TokenFace.vue';
import { scaleOf } from './token-look';

const props = defineProps<{
  tokens: TokenDto[]; width: number; height: number; step: number;
  /** Falso enquanto o mestre usa outra ferramenta sobre o mapa. */
  active: boolean; selected: string; names: boolean;
}>();
const emit = defineEmits<{ select: [id: string]; menu: [id: string, x: number, y: number]; move: [id: string, x: number, y: number] }>();

const drag = ref<{ id: string; x: number; y: number; fromX: number; fromY: number; moved: boolean } | null>(null);
const at = (t: TokenDto) => (drag.value?.id === t.id && drag.value.moved ? drag.value : t);
const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.round(v)));

function down(event: PointerEvent, t: TokenDto) {
  if (!t.movable || event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag.value = { id: t.id, x: t.x, y: t.y, fromX: event.clientX, fromY: event.clientY, moved: false };
}
function move(event: PointerEvent) {
  const d = drag.value;
  if (!d) return;
  // Poucos pixels de tremor ainda contam como clique.
  if (!d.moved && Math.hypot(event.clientX - d.fromX, event.clientY - d.fromY) < 6) return;
  const box = (event.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
  d.moved = true;
  d.x = clamp(((event.clientX - box.left) / box.width) * props.width, props.width);
  d.y = clamp(((event.clientY - box.top) / box.height) * props.height, props.height);
}
function up() {
  const d = drag.value;
  drag.value = null;
  if (d?.moved) emit('move', d.id, d.x, d.y);
}
/** Botão direito (ou toque longo no Android) abre a troca de imagem. */
function menu(event: MouseEvent, t: TokenDto) {
  if (!t.editable) return;
  event.preventDefault();
  drag.value = null;
  // Pelo teclado não há ponteiro: abre junto do token.
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  emit('menu', t.id, event.clientX || box.right, event.clientY || box.bottom);
}
/** Setas do teclado movem um passo. */
function key(event: KeyboardEvent, t: TokenDto) {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!by || !t.movable) return;
  event.preventDefault();
  emit('move', t.id, clamp(t.x + by[0]! * props.step, props.width), clamp(t.y + by[1]! * props.step, props.height));
}
</script>

<template>
  <div class="tokens" :class="{ idle: !active }">
    <button
      v-for="t in tokens" :key="t.id" type="button" class="token"
      :class="{ npc: t.npc, free: (t.style.art === 'figura' && t.figure) || t.sheetFigure, hidden: t.hidden, movable: t.movable, selected: t.id === selected }"
      :style="{ left: (at(t).x / width) * 100 + '%', top: (at(t).y / height) * 100 + '%', '--size': scaleOf(t.style), '--turn': `${t.style.rotation}deg`, '--flip': t.style.flip ? -1 : 1 }"
      :aria-label="`Token de ${t.name}`" :title="t.hidden ? `${t.name} (escondido dos jogadores)` : t.name"
      @pointerdown="down($event, t)" @pointermove="move" @pointerup="up" @pointercancel="drag = null"
      @click="emit('select', t.id)" @keydown="key($event, t)" @contextmenu="menu($event, t)"
    >
      <img v-if="t.style.art === 'figura' && t.figure" class="token-figure" :src="t.figure" alt="" draggable="false" />
      <img v-else-if="t.sheetFigure" class="token-figure" :src="t.sheetFigure" alt="" draggable="false" referrerpolicy="no-referrer" />
      <TokenFace v-else :name="t.name" :npc="t.npc" :portrait="t.portrait" :look="t.style" />
      <span v-if="t.conditions?.length" class="token-badge" :title="t.conditions.join(', ')">{{ t.conditions.length }}</span>
      <span v-if="names && t.style.label" class="token-name">{{ t.name }}</span>
    </button>
  </div>
</template>
