import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { campaignRuleSchema } from '@ordem/shared';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RulesService } from './rules.service.js';

type Input = z.output<typeof campaignRuleSchema>;

@Controller('api/campaigns/:campaignId/rules')
@UseGuards(SessionGuard, CampaignGuard)
export class RulesController {
  constructor(@Inject(RulesService) private readonly rules: RulesService) {}

  @Get()
  list(@Member() member: Membership) {
    return this.rules.list(member);
  }

  @Post()
  @MasterOnly()
  create(@Member() member: Membership, @Body(new ZodPipe(campaignRuleSchema)) body: Input) {
    return this.rules.create(member, body);
  }

  @Put(':ruleId')
  @MasterOnly()
  @HttpCode(204)
  update(
    @Member() member: Membership,
    @Param('ruleId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(campaignRuleSchema)) body: Input,
  ) {
    return this.rules.update(member, id, body);
  }

  @Delete(':ruleId')
  @MasterOnly()
  @HttpCode(204)
  remove(@Member() member: Membership, @Param('ruleId', ParseUUIDPipe) id: string) {
    return this.rules.remove(member, id);
  }
}
