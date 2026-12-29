<script setup lang="ts">
import type { TokenDto } from '@ordem/shared';
import { ref } from 'vue';

const props = defineProps<{
  tokens: TokenDto[]; width: number; height: number; step: number;
  /** Falso enquanto o mestre usa outra ferramenta sobre o mapa. */
  active: boolean; selected: string;
}>();
const emit = defineEmits<{ select: [id: string]; move: [id: string, x: number, y: number] }>();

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
      :class="{ npc: t.npc, hidden: t.hidden, movable: t.movable, selected: t.id === selected }"
      :style="{ left: (at(t).x / width) * 100 + '%', top: (at(t).y / height) * 100 + '%' }"
      :aria-label="`Token de ${t.name}`" :title="t.name"
      @pointerdown="down($event, t)" @pointermove="move" @pointerup="up" @pointercancel="drag = null"
      @click="emit('select', t.id)" @keydown="key($event, t)"
    >
      <img v-if="t.portrait" :src="t.portrait" alt="" draggable="false" referrerpolicy="no-referrer" />
      <span v-else>{{ t.name.slice(0, 2) }}</span>
    </button>
  </div>
</template>
