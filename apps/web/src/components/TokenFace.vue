<script setup lang="ts">
import type { TokenStyle } from '@ordem/shared';
import { computed, useId } from 'vue';
import { frameSvg } from './token-frames';
import { colorsOf, frameOf, glyphs } from './token-look';

const props = defineProps<{ name: string; npc: boolean; look: TokenStyle; portrait?: string }>();
const id = useId();
const initials = computed(() => props.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase());
const glyph = computed(() => glyphs[props.look.art]);
const colors = computed(() => colorsOf(props.look, props.npc));
/** Só constantes do desenho entram aqui; nada digitado pelo usuário. */
const frame = computed(() => frameSvg(frameOf(props.look, props.npc), colors.value, id));
</script>

<template>
  <span v-if="look.frame === 'auto' && look.art === 'retrato' && portrait" class="face-plain" :style="{ '--turn': `${look.rotation}deg`, '--flip': look.flip ? -1 : 1 }">
    <img :src="portrait" alt="" draggable="false" referrerpolicy="no-referrer" />
  </span>
  <span v-else class="face-frame" :style="{ '--ring': colors[1], '--turn': `${look.rotation}deg`, '--flip': look.flip ? -1 : 1 }">
    <span class="face-inner">
      <svg v-if="glyph" viewBox="0 0 24 24" aria-hidden="true"><path :d="glyph" fill-rule="evenodd" /></svg>
      <img v-else-if="(look.art === 'retrato' || look.art === 'figura') && portrait" :src="portrait" :class="{ top: look.focus === 'topo' }" alt="" draggable="false" referrerpolicy="no-referrer" />
      <span v-else class="initials">{{ initials }}</span>
    </span>
    <svg class="frame-art" viewBox="0 0 100 100" aria-hidden="true" v-html="frame" />
  </span>
</template>
