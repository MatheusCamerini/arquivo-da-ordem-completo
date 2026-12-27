import { ref } from 'vue';

/** Estado de envio e mensagem de erro para ações da interface. */
export function useAction() {
  const busy = ref(false);
  const error = ref('');

  async function run(action: () => Promise<unknown>) {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    try {
      await action();
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Algo deu errado';
    } finally {
      busy.value = false;
    }
  }

  return { busy, error, run };
}
