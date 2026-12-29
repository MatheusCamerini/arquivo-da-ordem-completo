import { defineComponent, h } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { useSession } from './stores/session';
import CampaignView from './views/CampaignView.vue';
import CampaignsView from './views/CampaignsView.vue';
import CharacterView from './views/CharacterView.vue';
import MapView from './views/MapView.vue';
import RulesView from './views/RulesView.vue';
import LoginView from './views/LoginView.vue';
import ResetView from './views/ResetView.vue';

/** Recria a tela ao atravessar um portal de um mapa para outro. */
const MapPage = defineComponent({
  props: { id: { type: String, required: true }, mapId: { type: String, required: true } },
  setup: (props) => () => h(MapView, { key: props.mapId, id: props.id, mapId: props.mapId }),
});

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/entrar', component: LoginView, meta: { public: true } },
    { path: '/redefinir-senha', component: ResetView, meta: { public: true } },
    { path: '/', component: CampaignsView },
    { path: '/campanhas/:id', component: CampaignView, props: true },
    { path: '/campanhas/:id/fichas/:characterId', component: CharacterView, props: true },
    { path: '/campanhas/:id/mapas/:mapId', component: MapPage, props: true },
    { path: '/campanhas/:id/regras', component: RulesView, props: true },
    { path: '/convite/:code', component: CampaignsView, props: true },
    { path: '/:rest(.*)', redirect: '/' },
  ],
});

// Só conveniência de interface: quem autoriza de verdade é a API.
router.beforeEach(async (to) => {
  const session = useSession();
  try {
    await session.load();
  } catch {
    if (!to.meta.public) return { path: '/entrar', query: { destino: to.fullPath } };
  }
  if (!to.meta.public && !session.user) return { path: '/entrar', query: { destino: to.fullPath } };
});
