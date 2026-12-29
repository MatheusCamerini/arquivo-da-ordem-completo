<script setup lang="ts">
import { parseAttackTest, parseDamage } from '@ordem/rules';
import type { Gear } from '@ordem/shared';

defineProps<{ attacks: Gear['attacks'] }>();
const empty = () => ({ name: '', test: '', damage: '', critical: '', range: '', description: '' });
</script>

<template>
  <h3>Ataques anotados à mão</h3>
  <p class="muted">Depois de salvar a ficha, role o ataque e o dano na aba “Dados”.</p>
  <div v-for="(a, i) in attacks" :key="i" class="entry">
    <label class="info">Nome<input v-model="a.name" maxlength="120" /></label>
    <label>Dados de ataque<input v-model="a.test" placeholder="ex.: 2d20+5" maxlength="60" /></label>
    <label>Dados de dano<input v-model="a.damage" placeholder="ex.: 1d8+2 corte" maxlength="60" /></label>
    <label>Crítico<input v-model="a.critical" placeholder="ex.: 19/x3" maxlength="30" /></label>
    <label>Alcance<input v-model="a.range" placeholder="ex.: curto" maxlength="30" /></label>
    <label class="info">Descrição<textarea v-model="a.description" rows="2" maxlength="1000"></textarea></label>
    <p v-if="a.test && !parseAttackTest(a.test)" class="error info">Para rolar o ataque, use dados de 20 lados, como 2d20+5.</p>
    <p v-if="a.damage && !parseDamage(a.damage)" class="error info">Para rolar o dano, comece pelos dados, como 1d8+2.</p>
    <button type="button" class="link" @click="attacks.splice(i, 1)">Remover</button>
  </div>
  <button type="button" class="ghost" @click="attacks.push(empty())">Adicionar ataque</button>
</template>
