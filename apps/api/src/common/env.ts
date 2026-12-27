import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  return value;
}

// No Render, RENDER_EXTERNAL_URL é preenchida automaticamente.
const origins = (process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);
if (origins.length === 0) throw new Error('Defina APP_ORIGIN (ex.: http://localhost:3000)');

const adminKey = process.env.ADMIN_KEY ?? '';
if (adminKey && adminKey.length < 32) throw new Error('ADMIN_KEY precisa de ao menos 32 caracteres');

export const env = {
  databaseUrl: required('DATABASE_URL'),
  port: Number(process.env.PORT ?? 3000),
  origins,
  secureCookies: origins.every((o) => o.startsWith('https://')),
  adminKey,
};
