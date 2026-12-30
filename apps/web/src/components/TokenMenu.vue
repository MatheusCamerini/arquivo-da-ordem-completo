<script setup lang="ts">
import type { TokenDto, TokenStyle } from '@ordem/shared';
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import TokenPose from './TokenPose.vue';
import TokenSize from './TokenSize.vue';
import TokenFigures from './TokenFigures.vue';

const props = defineProps<{ token: TokenDto; busy: boolean; x: number; y: number }>();
const emit = defineEmits<{ change: [style: TokenStyle]; refresh: []; close: [] }>();
const box = useTemplateRef('box');
const place = ref({ left: '0px', top: '0px' });
/** Abre onde se clicou, sem sair da tela. */
async function fit() {
  await nextTick();
  const el = box.value!;
  place.value = {
    left: `${Math.max(8, Math.min(props.x, innerWidth - el.offsetWidth - 8))}px`,
    top: `${Math.max(8, Math.min(props.y, innerHeight - el.offsetHeight - 8))}px`,
  };
}
const outside = (e: PointerEvent) => !box.value?.contains(e.target as Node) && emit('close');
const escape = (e: KeyboardEvent) => e.key === 'Escape' && emit('close');
onMounted(() => {
  addEventListener('pointerdown', outside, true);
  addEventListener('keydown', escape);
  void fit().then(() => box.value?.querySelector('button')?.focus());
});
onUnmounted(() => {
  removeEventListener('pointerdown', outside, true);
  removeEventListener('keydown', escape);
});
watch(() => [props.x, props.y, props.token.figures?.length], fit);
</script>

<template>
  <Teleport to="body">
    <div ref="box" class="token-menu" :style="place" role="dialog" :aria-label="`Token de ${token.name}: tamanho e imagens`">
      <strong>{{ token.name }}</strong>
      <TokenSize :token="token" :busy="busy" @change="emit('change', $event)" />
      <TokenPose :token="token" :busy="busy" @change="emit('change', $event)" />
      <TokenFigures :token="token" :busy="busy" @change="emit('change', $event)" @refresh="emit('refresh')" @chosen="emit('close')" />
    </div>
  </Teleport>
</template>
