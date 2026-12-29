<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { focusWindow, windows, type SheetWindow } from '../windows';

const props = defineProps<{ campaignId: string }>();
/** A ordem na página nunca muda: mover um iframe no DOM o recarregaria. */
const list = computed(() => (windows.campaignId === props.campaignId ? windows.list : []));

const frames = new Map<string, HTMLIFrameElement>();
const setFrame = (id: string, el: unknown) => (el ? frames.set(id, el as HTMLIFrameElement) : frames.delete(id));
const unsaved = (id: string) =>
  !!(frames.get(id)?.contentWindow as (Window & { sheetDirty?: () => boolean }) | null | undefined)?.sheetDirty?.();

function close(w: SheetWindow) {
  if (unsaved(w.characterId) && !confirm(`A ficha de ${w.name} tem alterações não salvas. Fechar mesmo assim?`)) return;
  windows.list.splice(windows.list.indexOf(w), 1);
}
onBeforeRouteLeave(() =>
  !list.value.some((w) => unsaved(w.characterId)) || confirm('Há alterações não salvas numa janela de ficha. Sair mesmo assim?'));

const dragging = ref(false);
let start = { x: 0, y: 0, wx: 0, wy: 0 };
function down(event: PointerEvent, w: SheetWindow) {
  focusWindow(w);
  if ((event.target as HTMLElement).closest('button')) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  start = { x: event.clientX, y: event.clientY, wx: w.x, wy: w.y };
  dragging.value = true;
}
function move(event: PointerEvent, w: SheetWindow) {
  if (!dragging.value) return;
  w.x = Math.max(0, Math.min(window.innerWidth - 80, start.wx + event.clientX - start.x));
  w.y = Math.max(0, Math.min(window.innerHeight - 48, start.wy + event.clientY - start.y));
}
/** Clique dentro do iframe não chega aqui; o foco da página sim. */
const onBlur = () => setTimeout(() => {
  const w = list.value.find((n) => frames.get(n.characterId) === document.activeElement);
  if (w) focusWindow(w);
});
window.addEventListener('blur', onBlur);
onUnmounted(() => window.removeEventListener('blur', onBlur));
</script>

<template>
  <section
    v-for="w in list" :key="w.characterId" class="sheet-window" :class="{ minimized: w.minimized, dragging }"
    :style="{ left: w.x + 'px', top: w.y + 'px', zIndex: 20 + w.z }" :aria-label="`Ficha de ${w.name}`"
  >
    <header @pointerdown="down($event, w)" @pointermove="move($event, w)" @pointerup="dragging = false" @pointercancel="dragging = false">
      <strong>{{ w.name }}</strong>
      <button type="button" class="ghost" :aria-label="w.minimized ? `Restaurar ${w.name}` : `Minimizar ${w.name}`" @click="w.minimized = !w.minimized">{{ w.minimized ? '▢' : '—' }}</button>
      <button type="button" class="ghost" :aria-label="`Fechar ${w.name}`" @click="close(w)">✕</button>
    </header>
    <iframe
      v-show="!w.minimized" :ref="(el) => setFrame(w.characterId, el)" :title="`Ficha de ${w.name}`"
      :src="`/campanhas/${campaignId}/fichas/${w.characterId}?janela=1`"
    ></iframe>
  </section>
</template>
