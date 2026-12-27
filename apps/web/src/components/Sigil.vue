<script setup lang="ts">
// Desenho próprio: uma ilha de rochas com cara de caveira, árvore morta, lua
// cheia atrás e tentáculos saindo do mar. Não é símbolo de nenhuma obra.
defineProps<{ size: number }>();
</script>

<template>
  <svg class="sigil" :width="size" :height="size" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
    <!-- lua cheia, apagada -->
    <circle cx="56" cy="40" r="37" opacity=".16" />
    <!-- árvore morta, galhos como garras -->
    <path
      d="M47 36l2-9l-5-6l-9-1l-8 5l3-7l-8-3l12-1l8 3l-3-9l-6-5l10 4l5 9l2 6l3-8l-1-9l5-6l-2 8l3 6l8-5l3-8l1 10l9-1l8 5l-10-2l-8 3l-7 6l-4 8l1 10z"
    />
    <!-- tentáculos -->
    <path d="M9 84C1 73 2 62 9 57c5-3 10 0 9 4c-3-2-7 0-7 4c-1 6 4 10 7 17z" />
    <path d="M91 84c9-12 9-25 1-31c-6-4-13-1-11 5c2-3 7-2 8 2c2 7-3 14-9 22z" />
    <!-- ilha: olhos fundos, nariz e boca são vazados -->
    <path
      transform="translate(0 -3)"
      fill-rule="evenodd"
      d="M15 84l5-12l5-3l-1-10l6-5l1-9l7-3l4-7l8 2l5-4l6 5l8-1l3 8l8 4l-1 9l6 6l-2 10l6 4l3 11l-9-2l-5 3l-7-2l-3-9l-3 14l-3-12l-4 8l-3-10l-4 13l-3-12l-4 9l-3-9l-4 13l-3-12l-2 8l-7 1l-4-3z
         M29 50l18 10c-1 7-6 9-11 7c-5-2-8-8-7-17z
         M72 49c1 9-2 15-7 17c-5 2-10-1-11-7z
         M50 63l-4 9l3-1l1 2l2-3l3 2z"
    />
    <!-- pupilas acesas -->
    <g class="eyes" transform="translate(0 -3)">
      <path d="M37 59l5 2.500l-3 2.500z" />
      <path d="M64 58.500l-5 2.500l3 2.500z" />
    </g>
    <!-- mar agitado -->
    <path transform="translate(0 4)" d="M0 90l9-6l5 4l9-5l7 6l10-5l9 5l11-5l9 5l10-6l7 5l8-4l6 6l-9-2l-7 4l-10-4l-9 6l-10-5l-10 5l-10-5l-10 5l-8-5l-9 3z" />
  </svg>
</template>
