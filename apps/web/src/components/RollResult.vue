<script setup lang="ts">
import type { RollDto } from '@ordem/shared';
defineProps<{ roll: RollDto }>();
</script>

<template>
  <div class="roll-result" :class="roll.mark">
    <span class="roll-total">{{ roll.total }}</span>
    <div>
      <strong>{{ roll.label }}</strong>
      <span v-if="roll.mark === 'critico'" class="tag">Crítico</span>
      <span v-else-if="roll.mark === 'natural20'" class="tag">20 natural</span>
      <span v-if="roll.secret" class="tag">Secreta</span>
      <div v-if="roll.dice?.length" class="dice">
        <span v-for="(d, i) in roll.dice" :key="i" class="die" :class="{ dropped: !d.kept }" :title="`d${d.faces}`">{{ d.value }}</span>
      </div>
      <small class="muted">{{ roll.who }}<template v-if="roll.detail"> · {{ roll.detail }}</template></small>
    </div>
  </div>
</template>
