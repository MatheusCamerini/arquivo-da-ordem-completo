import { ConflictException, Controller, Inject, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Auth, SessionGuard } from '../auth/session.guard.js';
import type { ActiveSession } from '../auth/session.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import { readBody } from '../common/read-body.js';
import { RestoreService } from './restore.service.js';

/** Teto do arquivo enviado, para caber na memória do plano gratuito. */
const MAX_BACKUP = 100 * 1024 * 1024;

@Controller('api/backups')
@UseGuards(SessionGuard)
export class RestoreController {
  private busy = false;

  constructor(
    @Inject(RestoreService) private readonly restores: RestoreService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  @Post('restore')
  async restore(@Auth() session: ActiveSession, @Req() req: Request) {
    this.limiter.hit(`restore:${session.user.id}`, 10);
    // Uma restauração por vez no servidor inteiro.
    if (this.busy) throw new ConflictException('Há uma restauração em andamento. Tente em um minuto.');
    this.busy = true;
    try {
      return await this.restores.restore(session.user.id, await readBody(req, MAX_BACKUP));
    } finally {
      this.busy = false;
    }
  }
}
