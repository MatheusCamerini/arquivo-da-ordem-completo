import { Body, Controller, Get, HttpCode, Inject, Ip, Post, Res, UseGuards } from '@nestjs/common';
import { adminResetSchema, loginSchema, registerSchema, resetPasswordSchema } from '@ordem/shared';
import type { Response } from 'express';
import type { z } from 'zod';
import { RateLimiter } from '../common/rate-limit.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { AuthService } from './auth.service.js';
import { Auth, SessionGuard } from './session.guard.js';
import { SessionService, type ActiveSession } from './session.service.js';

@Controller('api/auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  @Post('register')
  async register(
    @Body(new ZodPipe(registerSchema)) body: z.output<typeof registerSchema>,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.limiter.hit(`register:${ip}`, 20);
    const user = await this.auth.register(body);
    await this.sessions.start(user.id, res);
    return user;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginSchema)) body: z.output<typeof loginSchema>,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.limiter.hit(`login:${ip}`, 50);
    this.limiter.hit(`login:${ip}:${body.email}`, 10);
    const user = await this.auth.verifyLogin(body.email, body.password);
    await this.sessions.start(user.id, res);
    return user;
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Auth() session: ActiveSession) {
    return session.user;
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(@Auth() session: ActiveSession, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(session.id, res);
    this.realtime.disconnectSession(session.id);
  }

  @Post('admin/password-reset')
  @HttpCode(200)
  createResetLink(@Body(new ZodPipe(adminResetSchema)) body: z.output<typeof adminResetSchema>, @Ip() ip: string) {
    this.limiter.hit(`admin:${ip}`, 10);
    return this.auth.createResetLink(body.adminKey, body.email);
  }

  @Post('password-reset')
  @HttpCode(204)
  async resetPassword(
    @Body(new ZodPipe(resetPasswordSchema)) body: z.output<typeof resetPasswordSchema>,
    @Ip() ip: string,
  ) {
    this.limiter.hit(`reset:${ip}`, 10);
    const userId = await this.auth.resetPassword(body.token, body.password);
    this.realtime.disconnectUser(userId);
  }
}
