import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { defaultSettings, type CampaignDto, type CampaignSettings } from '@ordem/shared';
import { hashToken, newToken } from '../common/crypto.js';
import { PrismaService } from '../common/prisma.service.js';
import { Prisma } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import type { Membership } from './campaign.guard.js';

const settingsOf = (value: Prisma.JsonValue): CampaignSettings => ({
  ...defaultSettings,
  ...(value as Partial<CampaignSettings>),
});

@Injectable()
export class CampaignsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  async list(userId: string) {
    const rows = await this.db.campaignMember.findMany({
      where: { userId },
      include: { campaign: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ id: r.campaignId, name: r.campaign.name, role: r.role }));
  }

  async create(userId: string, name: string) {
    const campaign = await this.db.campaign.create({
      data: {
        name,
        settings: { ...defaultSettings },
        members: { create: { userId, role: 'MASTER' } },
      },
    });
    this.realtime.addMember(userId, campaign.id, 'MASTER');
    return { id: campaign.id, name: campaign.name, role: 'MASTER' as const };
  }

  /** A resposta é montada campo a campo conforme o papel. */
  async get({ campaignId, role }: Membership): Promise<CampaignDto> {
    const campaign = await this.db.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      include: {
        members: { include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
      },
    });
    const isMaster = role === 'MASTER';
    const online = isMaster ? await this.realtime.onlineUserIds(campaignId) : null;
    return {
      id: campaign.id,
      name: campaign.name,
      role,
      members: campaign.members.map((m) => ({
        userId: m.userId,
        name: m.user.name,
        role: m.role,
        ...(online ? { email: m.user.email, online: online.has(m.userId) } : {}),
      })),
      ...(isMaster ? { settings: settingsOf(campaign.settings) } : {}),
    };
  }

  async update(campaignId: string, input: { name?: string; settings?: Partial<CampaignSettings> }) {
    const current = await this.db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
    await this.db.campaign.update({
      where: { id: campaignId },
      data: { name: input.name, settings: { ...settingsOf(current.settings), ...input.settings } },
    });
    this.realtime.campaignChanged(campaignId);
  }

  async remove(campaignId: string) {
    await this.db.campaign.delete({ where: { id: campaignId } });
    this.realtime.campaignDeleted(campaignId);
  }

  async removeMember(campaignId: string, userId: string) {
    const removed = await this.db.campaignMember.deleteMany({ where: { campaignId, userId, role: 'PLAYER' } });
    if (removed.count === 0) throw new NotFoundException('Jogador não encontrado nesta campanha');
    this.realtime.removeMember(userId, campaignId);
  }

  async leave({ campaignId, userId, role }: Membership) {
    if (role === 'MASTER') throw new BadRequestException('O mestre não pode sair; exclua a campanha');
    await this.removeMember(campaignId, userId);
  }

  async createInvite(campaignId: string, maxUses: number, expiresInDays: number) {
    const code = newToken(12);
    const invite = await this.db.invitation.create({
      data: {
        campaignId,
        maxUses,
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + expiresInDays * 86_400_000),
      },
      select: { id: true, expiresAt: true, maxUses: true, uses: true },
    });
    // O código só é devolvido agora; o banco guarda apenas o hash.
    return { ...invite, code };
  }

  listInvites(campaignId: string) {
    return this.db.invitation.findMany({
      where: {
        campaignId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        uses: { lt: this.db.invitation.fields.maxUses },
      },
      select: { id: true, expiresAt: true, maxUses: true, uses: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeInvite(campaignId: string, inviteId: string) {
    const result = await this.db.invitation.updateMany({
      where: { id: inviteId, campaignId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException('Convite não encontrado');
  }

  async join(userId: string, code: string) {
    const codeHash = hashToken(code);
    const invalid = () => new BadRequestException('Convite inválido, expirado ou esgotado');
    const result = await this.db.$transaction(async (tx) => {
      const invite = await tx.invitation.findUnique({ where: { codeHash } });
      if (!invite || invite.revokedAt || invite.expiresAt <= new Date()) throw invalid();
      const existing = await tx.campaignMember.findUnique({
        where: { campaignId_userId: { campaignId: invite.campaignId, userId } },
      });
      if (existing) return { campaignId: invite.campaignId, joined: false };
      // Incremento condicional: dois ingressos simultâneos não ultrapassam o limite.
      const claimed = await tx.invitation.updateMany({
        where: { id: invite.id, revokedAt: null, uses: { lt: this.db.invitation.fields.maxUses } },
        data: { uses: { increment: 1 } },
      });
      if (claimed.count !== 1) throw invalid();
      await tx.campaignMember.create({ data: { campaignId: invite.campaignId, userId, role: 'PLAYER' } });
      return { campaignId: invite.campaignId, joined: true };
    });
    if (result.joined) this.realtime.addMember(userId, result.campaignId, 'PLAYER');
    return { campaignId: result.campaignId };
  }
}
