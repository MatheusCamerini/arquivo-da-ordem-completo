<script setup lang="ts">
defineProps<{ players: { userId: string; name: string }[]; label: string }>();
const model = defineModel<string[]>({ required: true });
const toggle = (id: string) => {
  model.value = model.value.includes(id) ? model.value.filter((x) => x !== id) : [...model.value, id];
};
</script>

<template>
  <div class="picker" role="group" :aria-label="label">
    <span class="muted">{{ label }}</span>
    <button
      v-for="p in players" :key="p.userId" type="button" class="chip" :aria-pressed="model.includes(p.userId)" @click="toggle(p.userId)"
    >{{ model.includes(p.userId) ? '✓ ' : '' }}{{ p.name }}</button>
  </div>
</template>
