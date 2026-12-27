import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { rollSchema } from '@ordem/shared';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, Member, type Membership } from '../campaigns/campaign.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RollsService } from './rolls.service.js';

@Controller('api/campaigns/:campaignId')
@UseGuards(SessionGuard, CampaignGuard)
export class RollsController {
  constructor(@Inject(RollsService) private readonly rolls: RollsService) {}

  @Get('rolls')
  list(@Member() member: Membership) {
    return this.rolls.list(member);
  }

  @Post('characters/:id/rolls')
  roll(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rollSchema)) body: z.output<typeof rollSchema>,
  ) {
    return this.rolls.roll(member, id, body);
  }
}
