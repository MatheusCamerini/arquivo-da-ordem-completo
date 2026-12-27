import { Inject, Injectable } from '@nestjs/common';
import { parseCookie } from 'cookie';
import type { Response } from 'express';
import { hashToken, newToken } from '../common/crypto.js';
import { env } from '../common/env.js';
import { PrismaService } from '../common/prisma.service.js';

const COOKIE = 'sid';
const TTL_MS = 30 * 24 * 60 * 60_000;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}
export interface ActiveSession {
  id: string;
  expiresAt: Date;
  user: SessionUser;
}

@Injectable()
export class SessionService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async start(userId: string, res: Response) {
    const token = newToken();
    await this.db.authSession.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
    await this.db.authSession.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + TTL_MS) },
    });
    res.cookie(COOKIE, token, { ...this.cookieOptions(), maxAge: TTL_MS });
  }

  async resolve(cookieHeader: string | undefined): Promise<ActiveSession | null> {
    const token = cookieHeader ? parseCookie(cookieHeader)[COOKIE] : undefined;
    if (!token) return null;
    return this.db.authSession.findFirst({
      where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
      select: { id: true, expiresAt: true, user: { select: { id: true, name: true, email: true } } },
    });
  }

  async end(sessionId: string, res: Response) {
    await this.db.authSession.deleteMany({ where: { id: sessionId } });
    res.clearCookie(COOKIE, this.cookieOptions());
  }

  private cookieOptions() {
    return { httpOnly: true, sameSite: 'lax' as const, secure: env.secureCookies, path: '/' };
  }
}
