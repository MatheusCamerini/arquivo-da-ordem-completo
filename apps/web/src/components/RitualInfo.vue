<script setup lang="ts">
import { ritualText } from '@ordem/rules';
import { computed } from 'vue';

const props = defineProps<{ id: string }>();
const text = computed(() => ritualText(props.id));
</script>

<template>
  <div v-if="text" class="ritual-info">
    <p class="muted">{{ text.header }}</p>
    <p>{{ text.effect }}</p>
    <p v-if="text.discente"><strong>Discente:</strong> {{ text.discente }}</p>
    <p v-if="text.verdadeiro"><strong>Verdadeiro:</strong> {{ text.verdadeiro }}</p>
  </div>
</template>
