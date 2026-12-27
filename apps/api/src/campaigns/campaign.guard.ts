import {
  createParamDecorator,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@ordem/shared';
import { z } from 'zod';
import type { AuthedRequest } from '../auth/session.guard.js';
import { PrismaService } from '../common/prisma.service.js';

export interface Membership {
  campaignId: string;
  userId: string;
  role: Role;
}
type MemberRequest = AuthedRequest & { membership: Membership };

export const MasterOnly = () => SetMetadata('masterOnly', true);

export const Member = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<MemberRequest>().membership,
);

/**
 * Deve vir depois de SessionGuard. O papel é sempre lido do banco.
 * Quem não é membro recebe 404, para não confirmar que a campanha existe.
 */
@Injectable()
export class CampaignGuard implements CanActivate {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<MemberRequest>();
    const campaignId = z.uuid().safeParse(req.params.campaignId);
    const membership = campaignId.success
      ? await this.db.campaignMember.findUnique({
          where: { campaignId_userId: { campaignId: campaignId.data, userId: req.auth.user.id } },
          select: { campaignId: true, userId: true, role: true },
        })
      : null;
    if (!membership) throw new NotFoundException('Campanha não encontrada');
    if (this.reflector.get('masterOnly', context.getHandler()) && membership.role !== 'MASTER') {
      throw new ForbiddenException('Apenas o mestre pode fazer isso');
    }
    req.membership = membership;
    return true;
  }
}
