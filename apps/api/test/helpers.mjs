// Apoio aos testes de integração: sobem a API compilada contra um PostgreSQL real.
// Exigem TEST_DATABASE_URL apontando para um banco DESCARTÁVEL e já migrado.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { io } from 'socket.io-client';

export const url = process.env.TEST_DATABASE_URL;
export const port = 3999;
export const origin = `http://localhost:${port}`;
export const adminKey = 'chave-de-teste-com-mais-de-32-caracteres';
const run = Date.now();

export async function call(method, path, { cookie, body, from = origin } = {}) {
  const res = await fetch(origin + path, {
    method,
    headers: {
      ...(from ? { origin: from } : {}),
      ...(cookie ? { cookie } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return {
    status: res.status,
    data: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text,
    cookie: res.headers.get('set-cookie')?.split(';')[0],
    setCookie: res.headers.get('set-cookie'),
  };
}

export async function register(name) {
  const email = `${name}-${run}@teste.local`;
  const res = await call('POST', '/api/auth/register', { body: { name, email, password: 'senha-muito-segura' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return { ...res.data, cookie: res.cookie, setCookie: res.setCookie };
}

export function connect(cookie, from = origin) {
  const socket = io(origin, { transports: ['websocket'], extraHeaders: { origin: from, cookie }, reconnection: false });
  socket.events = [];
  socket.onAny((name, payload) => socket.events.push([name, payload]));
  return new Promise((ok, fail) => {
    socket.once('connect', () => ok(socket));
    socket.once('connect_error', fail);
  });
}
export const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

export async function startServer() {
  let log = '';
  const server = spawn('node', [resolve(import.meta.dirname, '../dist/main.js')], {
    env: { ...process.env, DATABASE_URL: url, PORT: String(port), APP_ORIGIN: origin, ADMIN_KEY: adminKey },
  });
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`${origin}/health`)).ok) break;
    } catch {}
    await wait(100);
  }
  return () => {
    server.kill();
    if (process.env.SHOW_LOG) console.log(log);
  };
}
