import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { campaignRuleSchema, CampaignRuleDto } from '@ordem/shared';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { PrismaService } from '../common/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

const MAX_RULES = 200;
const fields = { id: true, title: true, body: true, visible: true } as const;
type Input = z.output<typeof campaignRuleSchema>;

@Injectable()
export class RulesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  /** Jogadores nunca recebem as regras ocultas. */
  list(m: Membership): Promise<CampaignRuleDto[]> {
    return this.db.campaignRule.findMany({
      where: { campaignId: m.campaignId, ...(m.role === 'MASTER' ? {} : { visible: true }) },
      orderBy: { createdAt: 'asc' },
      select: fields,
    });
  }

  async create(m: Membership, input: Input): Promise<CampaignRuleDto> {
    if ((await this.db.campaignRule.count({ where: { campaignId: m.campaignId } })) >= MAX_RULES) {
      throw new BadRequestException('Limite de regras atingido nesta campanha');
    }
    const rule = await this.db.campaignRule.create({ data: { campaignId: m.campaignId, ...input }, select: fields });
    this.realtime.campaignChanged(m.campaignId);
    return rule;
  }

  async update(m: Membership, id: string, input: Input) {
    const { count } = await this.db.campaignRule.updateMany({ where: { id, campaignId: m.campaignId }, data: input });
    if (!count) throw new NotFoundException('Regra não encontrada');
    this.realtime.campaignChanged(m.campaignId);
  }

  async remove(m: Membership, id: string) {
    const { count } = await this.db.campaignRule.deleteMany({ where: { id, campaignId: m.campaignId } });
    if (!count) throw new NotFoundException('Regra não encontrada');
    this.realtime.campaignChanged(m.campaignId);
  }
}
