import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { combatantsSchema, combatEntrySchema, combatRollSchema } from '@ordem/shared';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { CombatService } from './combat.service.js';

@Controller('api/campaigns/:campaignId/combat')
@UseGuards(SessionGuard, CampaignGuard)
export class CombatController {
  constructor(@Inject(CombatService) private readonly combat: CombatService) {}

  @Get()
  get(@Member() member: Membership) {
    return this.combat.get(member);
  }

  @Post()
  @MasterOnly()
  @HttpCode(204)
  add(@Member() member: Membership, @Body(new ZodPipe(combatantsSchema)) body: z.output<typeof combatantsSchema>) {
    return this.combat.add(member, body.characterIds);
  }

  @Post('roll')
  @HttpCode(204)
  roll(@Member() member: Membership, @Body(new ZodPipe(combatRollSchema)) body: z.output<typeof combatRollSchema>) {
    return this.combat.roll(member, body.entryId);
  }

  @Post('next')
  @HttpCode(204)
  next(@Member() member: Membership) {
    return this.combat.next(member);
  }

  @Patch('entries/:entryId')
  @MasterOnly()
  @HttpCode(204)
  edit(
    @Member() member: Membership,
    @Param('entryId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(combatEntrySchema)) body: z.output<typeof combatEntrySchema>,
  ) {
    return this.combat.edit(member, id, body);
  }

  @Delete('entries/:entryId')
  @MasterOnly()
  @HttpCode(204)
  remove(@Member() member: Membership, @Param('entryId', ParseUUIDPipe) id: string) {
    return this.combat.remove(member, id);
  }

  @Delete()
  @MasterOnly()
  @HttpCode(204)
  end(@Member() member: Membership) {
    return this.combat.end(member);
  }
}
