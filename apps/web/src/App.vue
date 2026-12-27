<script setup lang="ts">
import { useRouter } from 'vue-router';
import Sigil from './components/Sigil.vue';
import { useSession } from './stores/session';

const session = useSession();
const router = useRouter();

async function logout() {
  await session.logout();
  await router.push('/entrar');
}
</script>

<template>
  <header class="topbar">
    <RouterLink to="/" class="brand"><Sigil :size="30" />Arquivo da Ordem</RouterLink>
    <div v-if="session.user" class="row">
      <span class="muted">{{ session.user.name }}</span>
      <button class="ghost" @click="logout">Sair</button>
    </div>
  </header>
  <main>
    <RouterView :key="$route.path" />
  </main>
</template>
