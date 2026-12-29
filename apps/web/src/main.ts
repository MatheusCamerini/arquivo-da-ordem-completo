import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import '@fontsource-variable/manrope';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import './styles.css';

// Ficha dentro de uma janela flutuante: sem o cabeçalho do site.
if (new URLSearchParams(location.search).has('janela')) document.documentElement.classList.add('janela');

createApp(App).use(createPinia()).use(router).mount('#app');
