<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PasswordInput from '../components/PasswordInput.vue';
import Sigil from '../components/Sigil.vue';
import { useSession } from '../stores/session';
import { useAction } from '../useAction';

const session = useSession();
const route = useRoute();
const router = useRouter();
const creating = ref(false);
const form = reactive({ name: '', email: '', password: '' });
const { busy, error, run } = useAction();

const submit = () =>
  run(async () => {
    if (creating.value) await session.register(form.name, form.email, form.password);
    else await session.login(form.email, form.password);
    const to = String(route.query.destino ?? '/');
    // Aceita apenas caminhos internos.
    await router.push(to.startsWith('/') && !to.startsWith('//') ? to : '/');
  });
</script>

<template>
  <section class="panel narrow login">
    <Sigil :size="96" />
    <h1>{{ creating ? 'Novo agente' : 'Identifique-se' }}</h1>
    <form @submit.prevent="submit">
      <label v-if="creating">Nome<input v-model="form.name" required minlength="2" maxlength="60" /></label>
      <label>E-mail<input v-model="form.email" type="email" required autocomplete="email" /></label>
      <label>
        Senha
        <PasswordInput
          v-model="form.password"
          required
          :minlength="creating ? 10 : 1"
          :autocomplete="creating ? 'new-password' : 'current-password'"
        />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button :disabled="busy">{{ creating ? 'Criar conta' : 'Entrar' }}</button>
    </form>
    <button class="link" @click="creating = !creating">
      {{ creating ? 'Já tenho conta' : 'Criar uma conta' }}
    </button>
    <p class="muted">Esqueceu a senha? Peça um link de redefinição ao dono do site.</p>
    <RouterLink class="muted" to="/redefinir-senha">Sou o dono do site</RouterLink>
  </section>
</template>
