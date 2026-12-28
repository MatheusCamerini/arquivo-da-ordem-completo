<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api';
import PasswordInput from '../components/PasswordInput.vue';
import { useSession } from '../stores/session';
import { useAction } from '../useAction';

// Com "#token" na URL: escolher nova senha. Sem ele: o dono do site gera um link.
const token = useRoute().hash.slice(1);
const session = useSession();
const done = ref(false);
const link = ref('');
const form = reactive({ password: '', email: '', adminKey: '' });
const { busy, error, run } = useAction();

const reset = () =>
  run(async () => {
    await api('POST', '/auth/password-reset', { token, password: form.password });
    session.clear();
    done.value = true;
  });

const generate = () =>
  run(async () => {
    link.value = '';
    const res = await api<{ url: string }>('POST', '/auth/admin/password-reset', {
      email: form.email,
      adminKey: form.adminKey,
    });
    link.value = res.url;
  });
</script>

<template>
  <section class="panel narrow">
    <template v-if="token">
      <h1>Nova senha</h1>
      <p v-if="done">Senha alterada. <RouterLink to="/entrar">Entrar</RouterLink></p>
      <form v-else @submit.prevent="reset">
        <label>Nova senha<PasswordInput v-model="form.password" required minlength="10" autocomplete="new-password" /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button :disabled="busy">Salvar</button>
      </form>
    </template>
    <template v-else>
      <h1>Gerar link de redefinição</h1>
      <form @submit.prevent="generate">
        <label>E-mail da conta<input v-model="form.email" type="email" required /></label>
        <label>Chave de administração<PasswordInput v-model="form.adminKey" required autocomplete="off" /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button :disabled="busy">Gerar link</button>
      </form>
      <template v-if="link">
        <p>Envie este link só para a pessoa. Vale por 1 hora e um único uso.</p>
        <input :value="link" readonly @focus="($event.target as HTMLInputElement).select()" />
      </template>
    </template>
  </section>
</template>
