import { Body, Controller, Delete, Get, HttpCode, Inject, Ip, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { createCampaignSchema, createInviteSchema, joinSchema, updateCampaignSchema } from '@ordem/shared';
import type { z } from 'zod';
import { Auth, SessionGuard } from '../auth/session.guard.js';
import type { ActiveSession } from '../auth/session.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from './campaign.guard.js';
import { CampaignsService } from './campaigns.service.js';

@Controller('api')
@UseGuards(SessionGuard)
export class CampaignsController {
  constructor(
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  @Get('campaigns')
  list(@Auth() session: ActiveSession) {
    return this.campaigns.list(session.user.id);
  }

  @Post('campaigns')
  create(
    @Auth() session: ActiveSession,
    @Body(new ZodPipe(createCampaignSchema)) body: z.output<typeof createCampaignSchema>,
  ) {
    return this.campaigns.create(session.user.id, body.name);
  }

  @Post('invites/join')
  @HttpCode(200)
  join(
    @Auth() session: ActiveSession,
    @Body(new ZodPipe(joinSchema)) body: z.output<typeof joinSchema>,
    @Ip() ip: string,
  ) {
    this.limiter.hit(`join:${ip}`, 20);
    return this.campaigns.join(session.user.id, body.code);
  }

  @Get('campaigns/:campaignId')
  @UseGuards(CampaignGuard)
  get(@Member() member: Membership) {
    return this.campaigns.get(member);
  }

  @Patch('campaigns/:campaignId')
  @HttpCode(204)
  @UseGuards(CampaignGuard)
  @MasterOnly()
  update(
    @Member() member: Membership,
    @Body(new ZodPipe(updateCampaignSchema)) body: z.output<typeof updateCampaignSchema>,
  ) {
    return this.campaigns.update(member.campaignId, body);
  }

  @Delete('campaigns/:campaignId')
  @HttpCode(204)
  @UseGuards(CampaignGuard)
  @MasterOnly()
  remove(@Member() member: Membership) {
    return this.campaigns.remove(member.campaignId);
  }

  @Post('campaigns/:campaignId/leave')
  @HttpCode(204)
  @UseGuards(CampaignGuard)
  leave(@Member() member: Membership) {
    return this.campaigns.leave(member);
  }

  @Delete('campaigns/:campaignId/members/:userId')
  @HttpCode(204)
  @UseGuards(CampaignGuard)
  @MasterOnly()
  removeMember(@Member() member: Membership, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.campaigns.removeMember(member.campaignId, userId);
  }

  @Get('campaigns/:campaignId/invites')
  @UseGuards(CampaignGuard)
  @MasterOnly()
  invites(@Member() member: Membership) {
    return this.campaigns.listInvites(member.campaignId);
  }

  @Post('campaigns/:campaignId/invites')
  @UseGuards(CampaignGuard)
  @MasterOnly()
  createInvite(
    @Member() member: Membership,
    @Body(new ZodPipe(createInviteSchema)) body: z.output<typeof createInviteSchema>,
  ) {
    return this.campaigns.createInvite(member.campaignId, body.maxUses, body.expiresInDays);
  }

  @Delete('campaigns/:campaignId/invites/:inviteId')
  @HttpCode(204)
  @UseGuards(CampaignGuard)
  @MasterOnly()
  revokeInvite(@Member() member: Membership, @Param('inviteId', ParseUUIDPipe) inviteId: string) {
    return this.campaigns.revokeInvite(member.campaignId, inviteId);
  }
}
