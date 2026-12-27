import {
  createParamDecorator,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessionService, type ActiveSession } from './session.service.js';

export type AuthedRequest = Request & { auth: ActiveSession };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(SessionService) private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const session = await this.sessions.resolve(req.headers.cookie);
    if (!session) throw new UnauthorizedException('Faça login para continuar');
    req.auth = session;
    return true;
  }
}

export const Auth = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().auth,
);
