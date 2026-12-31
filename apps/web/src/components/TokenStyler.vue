<script setup lang="ts">
import { tokenArts, tokenColors, tokenFrames, type TokenDto, type TokenStyle } from '@ordem/shared';
import { computed } from 'vue';
import TokenPose from './TokenPose.vue';
import TokenSize from './TokenSize.vue';
import TokenFigures from './TokenFigures.vue';
import TokenFace from './TokenFace.vue';
import { colorsOf, glyphs } from './token-look';

const props = defineProps<{ token: TokenDto; busy: boolean }>();
const emit = defineEmits<{ change: [style: TokenStyle]; refresh: [] }>();
const figure = computed(() => props.token.style.art === 'figura' && !!props.token.figure);
const choices = tokenArts.filter((a) => a !== 'figura');
const set = (patch: Partial<TokenStyle>) => emit('change', { ...props.token.style, ...patch });

const frameNames = { auto: 'Sem moldura', corda: 'Corda', ferro: 'Ferro', selo: 'Selo de cera', sangue: 'Sangue', morte: 'Morte', conhecimento: 'Conhecimento', energia: 'Energia', medo: 'Medo' };
const artNames = { retrato: 'Imagem da ficha', inicial: 'Iniciais', caveira: 'Caveira', olho: 'Olho', espada: 'Espada', chama: 'Chama', estrela: 'Estrela', cruz: 'Cruz', ancora: 'Âncora', figura: 'Figura própria' };
</script>

<template>
  <details class="side-group styler">
    <summary>Aparência do token</summary>
    <fieldset>
      <legend>Imagens do token (botão direito no mapa troca mais rápido)</legend>
      <TokenFigures :token="token" :busy="busy" @change="emit('change', $event)" @refresh="emit('refresh')" />
    </fieldset>
    <fieldset v-if="!figure" :disabled="busy">
      <legend>Moldura</legend>
      <div class="choices frames">
        <button v-for="f in tokenFrames" :key="f" type="button" class="choice" :aria-pressed="token.style.frame === f" :aria-label="frameNames[f]" @click="set({ frame: f })">
          <TokenFace :name="token.name" :npc="token.npc" :portrait="token.portrait" :look="{ ...token.style, frame: f }" />
          <span>{{ frameNames[f] }}</span>
        </button>
      </div>
    </fieldset>
    <fieldset v-if="!figure" :disabled="busy">
      <legend>Tingir de outra cor</legend>
      <div class="swatches">
        <button
          v-for="c in tokenColors" :key="c" type="button" class="swatch" :class="{ auto: c === 'auto' }"
          :style="c === 'auto' ? {} : { background: colorsOf({ ...token.style, color: c }, token.npc)[1] }"
          :aria-pressed="token.style.color === c" :aria-label="c === 'auto' ? 'Cor original' : c" :title="c === 'auto' ? 'original' : c"
          @click="set({ color: c })"
        />
      </div>
    </fieldset>
    <fieldset v-if="!figure" :disabled="busy">
      <legend>Desenho</legend>
      <div class="choices">
        <button v-for="a in choices" :key="a" type="button" class="choice" :aria-pressed="token.style.art === a" :aria-label="artNames[a]" :title="artNames[a]" @click="set({ art: a })">
          <TokenFace :name="token.name" :npc="token.npc" :portrait="token.portrait" :look="{ ...token.style, art: a }" />
        </button>
      </div>
    </fieldset>
    <TokenSize :token="token" :busy="busy" @change="emit('change', $event)" />
    <TokenPose :token="token" :busy="busy" @change="emit('change', $event)" />
    <label v-if="token.portrait && !glyphs[token.style.art] && token.style.art === 'retrato' && token.style.frame !== 'auto'" class="check">
      <input type="checkbox" :checked="token.style.focus === 'topo'" :disabled="busy" @change="set({ focus: token.style.focus === 'topo' ? 'centro' : 'topo' })" />Mostrar a parte de cima da imagem (rosto)
    </label>
    <label class="check"><input type="checkbox" :checked="token.style.label" :disabled="busy" @change="set({ label: !token.style.label })" />Mostrar o nome embaixo deste token</label>
    <p class="muted">Vale para esta ficha em todos os mapas.</p>
  </details>
</template>
