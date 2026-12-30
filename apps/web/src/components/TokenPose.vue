<script setup lang="ts">
import type { TokenDto, TokenStyle } from '@ordem/shared';

const props = defineProps<{ token: TokenDto; busy: boolean }>();
const emit = defineEmits<{ change: [style: TokenStyle] }>();
const set = (patch: Partial<TokenStyle>) => emit('change', { ...props.token.style, ...patch });
const turn = (by: number) => set({ rotation: (props.token.style.rotation + by + 360) % 360 });
</script>

<template>
  <div class="token-pose" role="group" aria-label="Girar e espelhar">
    <button type="button" class="ghost" :disabled="busy" aria-label="Girar para a esquerda" title="Girar para a esquerda" @click="turn(-45)">↺</button>
    <button type="button" class="ghost" :disabled="busy" aria-label="Girar para a direita" title="Girar para a direita" @click="turn(45)">↻</button>
    <button type="button" class="ghost" :disabled="busy" :aria-pressed="token.style.flip" @click="set({ flip: !token.style.flip })">Espelhar</button>
    <button v-if="token.style.rotation || token.style.flip" type="button" class="link" :disabled="busy" @click="set({ rotation: 0, flip: false })">Desfazer</button>
  </div>
</template>
