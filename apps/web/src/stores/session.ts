import type { UserDto } from '@ordem/shared';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, ApiError } from '../api';
import { closeSocket } from '../socket';

export const useSession = defineStore('session', () => {
  const user = ref<UserDto | null>(null);
  const loaded = ref(false);

  async function load() {
    if (loaded.value) return;
    try {
      user.value = await api<UserDto>('GET', '/auth/me');
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
    loaded.value = true;
  }

  async function login(email: string, password: string) {
    user.value = await api<UserDto>('POST', '/auth/login', { email, password });
    loaded.value = true;
  }

  async function register(name: string, email: string, password: string) {
    user.value = await api<UserDto>('POST', '/auth/register', { name, email, password });
    loaded.value = true;
  }

  function clear() {
    closeSocket();
    user.value = null;
  }

  async function logout() {
    await api('POST', '/auth/logout');
    clear();
  }

  return { user, loaded, load, login, register, logout, clear };
});
