import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { createCharacterSchema, updateCharacterSchema, vitalsSchema } from '@ordem/shared';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, Member, type Membership } from '../campaigns/campaign.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { CharactersService } from './characters.service.js';

@Controller('api/campaigns/:campaignId/characters')
@UseGuards(SessionGuard, CampaignGuard)
export class CharactersController {
  constructor(@Inject(CharactersService) private readonly characters: CharactersService) {}

  @Get()
  list(@Member() member: Membership) {
    return this.characters.list(member);
  }

  @Post()
  create(
    @Member() member: Membership,
    @Body(new ZodPipe(createCharacterSchema)) body: z.output<typeof createCharacterSchema>,
  ) {
    return this.characters.create(member, body);
  }

  @Get(':id')
  get(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.characters.get(member, id);
  }

  @Patch(':id')
  update(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateCharacterSchema)) body: z.output<typeof updateCharacterSchema>,
  ) {
    return this.characters.update(member, id, body);
  }

  @Post(':id/vitals')
  @HttpCode(200)
  vitals(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(vitalsSchema)) body: z.output<typeof vitalsSchema>,
  ) {
    return this.characters.vitals(member, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.characters.remove(member, id);
  }
}
