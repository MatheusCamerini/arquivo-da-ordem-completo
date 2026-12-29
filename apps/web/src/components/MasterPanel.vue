<script setup lang="ts">
import type { CampaignDto, InviteDto } from '@ordem/shared';
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { useAction } from '../useAction';

const props = defineProps<{ campaign: CampaignDto; invites: InviteDto[] }>();
const emit = defineEmits<{ changed: [] }>();
const router = useRouter();
const { busy, error, run } = useAction();
const name = ref(props.campaign.name);
const maxUses = ref(6);
const inviteLink = ref('');
const copied = ref(false);
watch(() => props.campaign.name, (value) => (name.value = value));

const base = () => `/campaigns/${props.campaign.id}`;
const change = (action: () => Promise<unknown>) =>
  run(async () => {
    await action();
    emit('changed');
  });

const invite = () =>
  change(async () => {
    const res = await api<{ code: string }>('POST', `${base()}/invites`, { maxUses: maxUses.value });
    inviteLink.value = `${location.origin}/convite/${res.code}`;
    copied.value = false;
  });

const copy = () =>
  run(async () => {
    await navigator.clipboard.writeText(inviteLink.value);
    copied.value = true;
  });

const revoke = (id: string) => change(() => api('DELETE', `${base()}/invites/${id}`));
const rename = () => change(() => api('PATCH', base(), { name: name.value }));
const setting = (key: 'playersEditVitals' | 'playersEditBuild' | 'playersMoveTokens', event: Event) =>
  change(() => api('PATCH', base(), { settings: { [key]: (event.target as HTMLInputElement).checked } }));
const remove = (userId: string, who: string) =>
  confirm(`Remover ${who} da campanha?`) && change(() => api('DELETE', `${base()}/members/${userId}`));
const destroy = () =>
  confirm(`Excluir "${props.campaign.name}"? Não há como desfazer.`) &&
  run(async () => {
    await api('DELETE', base());
    await router.push('/');
  });
</script>

<template>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <div class="grid">
    <section class="panel">
      <h2>Agentes</h2>
      <ul class="list">
        <li v-for="m in campaign.members" :key="m.userId">
          <span>
            <span class="dot" :class="{ on: m.online }" :title="m.online ? 'Conectado' : 'Desconectado'"></span>
            {{ m.name }} <small class="muted">{{ m.online ? 'conectado' : 'ausente' }} · {{ m.email }}</small>
          </span>
          <span v-if="m.role === 'MASTER'" class="tag">Mestre</span>
          <button v-else class="ghost" :disabled="busy" @click="remove(m.userId, m.name)">Remover</button>
        </li>
      </ul>
    </section>

    <section class="panel">
      <h2>Convites</h2>
      <form @submit.prevent="invite">
        <label>Quantas pessoas<input v-model.number="maxUses" type="number" min="1" max="20" required /></label>
        <button :disabled="busy">Gerar link (vale 7 dias)</button>
      </form>
      <template v-if="inviteLink">
        <p class="muted">Copie agora: o link não é mostrado de novo.</p>
        <input :value="inviteLink" readonly @focus="($event.target as HTMLInputElement).select()" />
        <button class="ghost" @click="copy">{{ copied ? 'Copiado' : 'Copiar' }}</button>
      </template>
      <ul class="list">
        <li v-for="i in invites" :key="i.id">
          <small>{{ i.uses }}/{{ i.maxUses }} usos · até {{ new Date(i.expiresAt).toLocaleDateString('pt-BR') }}</small>
          <button class="ghost" :disabled="busy" @click="revoke(i.id)">Revogar</button>
        </li>
      </ul>
    </section>

    <section class="panel">
      <h2>Configurações</h2>
      <form @submit.prevent="rename">
        <label>Nome da campanha<input v-model="name" required minlength="2" maxlength="80" /></label>
        <button :disabled="busy">Renomear</button>
      </form>
      <fieldset>
        <legend>Regras de edição das fichas</legend>
        <label class="check">
          <input type="checkbox" :checked="campaign.settings?.playersEditVitals" @change="setting('playersEditVitals', $event)" />
          Jogadores alteram PV, PE e SAN atuais
        </label>
        <label class="check">
          <input type="checkbox" :checked="campaign.settings?.playersEditBuild" @change="setting('playersEditBuild', $event)" />
          Jogadores alteram atributos, classe e NEX
        </label>
        <label class="check">
          <input type="checkbox" :checked="campaign.settings?.playersMoveTokens" @change="setting('playersMoveTokens', $event)" />
          Jogadores movem o próprio token no mapa
        </label>
      </fieldset>
      <button class="danger" :disabled="busy" @click="destroy">Excluir campanha</button>
    </section>
  </div>
</template>
