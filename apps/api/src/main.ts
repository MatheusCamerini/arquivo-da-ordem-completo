import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { env } from './common/env.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // Retratos podem ser um link externo.
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", ...env.origins.map((o) => o.replace(/^http/, 'ws'))],
        upgradeInsecureRequests: env.secureCookies ? [] : null,
      },
    },
  }),
);
// Proteção contra CSRF: toda alteração precisa partir de uma origem conhecida.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || env.origins.includes(req.headers.origin ?? '')) {
    return next();
  }
  res.status(403).json({ statusCode: 403, message: 'Origem não permitida' });
});
app.useBodyParser('json', { limit: '400kb' });

// Em produção o mesmo serviço entrega o frontend já compilado.
const webDist = resolve(import.meta.dirname, '../../web/dist');
if (existsSync(webDist)) {
  app.useStaticAssets(webDist);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage = req.method === 'GET' && !req.path.startsWith('/api') && req.path !== '/health' && req.accepts('html');
    if (isPage) return res.sendFile(resolve(webDist, 'index.html'));
    next();
  });
}

app.enableShutdownHooks();
await app.listen(env.port, '0.0.0.0');
console.log(`API ouvindo na porta ${env.port}`);
