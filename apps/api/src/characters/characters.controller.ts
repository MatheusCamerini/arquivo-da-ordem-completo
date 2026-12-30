import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { conditionsSchema, createCharacterSchema, transferSchema, sheetFolderSchema, imageLinkSchema, importCharacterSchema, MAX_PORTRAIT_BYTES, updateCharacterSchema, vitalsSchema, tokenStyleSchema } from '@ordem/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { readBody } from '../common/read-body.js';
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

  /** Cria uma ficha nova a partir do JSON exportado. */
  @Post('import')
  import(
    @Member() member: Membership,
    @Body(new ZodPipe(importCharacterSchema)) body: z.output<typeof importCharacterSchema>,
  ) {
    return this.characters.import(member, body);
  }

  @Get('transfer-targets')
  transferTargets(@Member() member: Membership) {
    return this.characters.transferTargets(member);
  }

  @Put('folder')
  @MasterOnly()
  @HttpCode(204)
  folder(@Member() member: Membership, @Body(new ZodPipe(sheetFolderSchema)) body: z.output<typeof sheetFolderSchema>) {
    return this.characters.setFolder(member, body.ids, body.folder);
  }

  @Put(':id/conditions')
  @HttpCode(204)
  conditions(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(conditionsSchema)) body: z.output<typeof conditionsSchema>,
  ) {
    return this.characters.conditions(member, id, body.conditions);
  }

  @Put(':id/token-style')
  @HttpCode(204)
  tokenStyle(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(tokenStyleSchema)) body: z.output<typeof tokenStyleSchema>,
  ) {
    return this.characters.tokenStyle(member, id, body);
  }

  @Post(':id/token-image')
  @HttpCode(204)
  async tokenImage(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Query('name') name: unknown, @Req() req: Request) {
    if (!req.headers['content-type']?.startsWith('image/')) throw new BadRequestException('Envie um arquivo de imagem');
    await this.characters.assertCanStyle(member, id);
    return this.characters.tokenImage(member, id, typeof name === 'string' ? name.trim().slice(0, 40) : '', await readBody(req, MAX_PORTRAIT_BYTES));
  }

  @Delete(':id/token-image/:imageId')
  @HttpCode(204)
  removeTokenImage(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string) {
    return this.characters.removeTokenImage(member, id, imageId);
  }

  @Post(':id/transfer')
  @HttpCode(204)
  transfer(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(transferSchema)) body: z.output<typeof transferSchema>,
  ) {
    return this.characters.transfer(member, id, body);
  }

  @Get(':id/image')
  async image(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const data = await this.characters.image(member, id);
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' }).send(data);
  }

  @Post(':id/image')
  @HttpCode(204)
  async upload(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    if (!req.headers['content-type']?.startsWith('image/')) throw new BadRequestException('Envie um arquivo de imagem');
    await this.characters.assertCanSetImage(member, id);
    return this.characters.upload(member, id, await readBody(req, MAX_PORTRAIT_BYTES));
  }

  @Put(':id/image-link')
  @HttpCode(204)
  link(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(imageLinkSchema)) body: z.output<typeof imageLinkSchema>,
  ) {
    return this.characters.link(member, id, body.url);
  }

  @Delete(':id/image')
  @HttpCode(204)
  removeImage(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.characters.removeImage(member, id);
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
