import { io, type Socket } from 'socket.io-client';
import { ref } from 'vue';

export const connected = ref(false);
let socket: Socket | null = null;

/** Uma única conexão. O socket só recebe avisos; os dados vêm da API. */
export function getSocket(): Socket {
  if (socket) return socket;
  socket = io({ transports: ['websocket'], reconnectionDelayMax: 30_000 });
  socket.on('connect', () => (connected.value = true));
  socket.on('disconnect', (reason) => {
    connected.value = false;
    // Desconexão iniciada pelo servidor não reconecta sozinha.
    if (reason === 'io server disconnect') setTimeout(() => socket?.connect(), 2000);
  });
  return socket;
}

export function closeSocket() {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  connected.value = false;
}
