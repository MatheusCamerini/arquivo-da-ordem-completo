import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe,
  Patch, Post, Put, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import {
  activeVariantSchema, folderSchema, fogSchema, giveItemSchema, markerSchema, MAX_UPLOAD_BYTES, tokenSchema, updateMapSchema, updateMarkerSchema,
  updateTokenSchema,
} from '@ordem/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { readBody } from '../common/read-body.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MapsService } from './maps.service.js';

const uploadQuery = z.object({
  name: z.string().trim().min(1, 'Informe o nome do mapa').max(80),
  folderId: z.uuid().optional(),
});

const variantQuery = z.object({ name: z.string().trim().min(1, 'Informe o nome da versão').max(40) });

@Controller('api/campaigns/:campaignId')
@UseGuards(SessionGuard, CampaignGuard)
export class MapsController {
  constructor(@Inject(MapsService) private readonly maps: MapsService) {}

  @Get('maps')
  list(@Member() member: Membership) {
    return this.maps.list(member);
  }

  @Post('maps')
  @MasterOnly()
  async create(
    @Member() member: Membership,
    @Query(new ZodPipe(uploadQuery)) query: z.output<typeof uploadQuery>,
    @Req() req: Request,
  ) {
    if (!req.headers['content-type']?.startsWith('image/')) throw new BadRequestException('Envie um arquivo de imagem');
    return this.maps.create(member, query.name, query.folderId ?? null, await readBody(req, MAX_UPLOAD_BYTES));
  }

  @Get('maps/:mapId')
  get(@Member() member: Membership, @Param('mapId', ParseUUIDPipe) id: string) {
    return this.maps.get(member, id);
  }

  @Get('maps/:mapId/image')
  async image(@Member() member: Membership, @Param('mapId', ParseUUIDPipe) id: string, @Res() res: Response) {
    const data = await this.maps.image(member, id);
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' }).send(data);
  }

  @Get('maps/:mapId/tokens/:tokenId/image')
  async tokenImage(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @Query('f', new ParseUUIDPipe({ optional: true })) imageId: string | undefined,
    @Res() res: Response,
  ) {
    const data = await this.maps.tokenImage(member, id, tokenId, imageId);
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' }).send(data);
  }

  @Patch('maps/:mapId')
  @MasterOnly()
  @HttpCode(204)
  update(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateMapSchema)) body: z.output<typeof updateMapSchema>,
  ) {
    return this.maps.update(member, id, body);
  }

  @Delete('maps/:mapId')
  @MasterOnly()
  @HttpCode(204)
  remove(@Member() member: Membership, @Param('mapId', ParseUUIDPipe) id: string) {
    return this.maps.remove(member, id);
  }

  @Post('maps/:mapId/variants')
  @MasterOnly()
  async addVariant(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Query(new ZodPipe(variantQuery)) query: z.output<typeof variantQuery>,
    @Req() req: Request,
  ) {
    if (!req.headers['content-type']?.startsWith('image/')) throw new BadRequestException('Envie um arquivo de imagem');
    return this.maps.addVariant(member, id, query.name, await readBody(req, MAX_UPLOAD_BYTES));
  }

  @Put('maps/:mapId/variant')
  @MasterOnly()
  @HttpCode(204)
  useVariant(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(activeVariantSchema)) body: z.output<typeof activeVariantSchema>,
  ) {
    return this.maps.useVariant(member, id, body.variantId);
  }

  @Delete('maps/:mapId/variants/:variantId')
  @MasterOnly()
  @HttpCode(204)
  removeVariant(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('variantId', ParseUUIDPipe) variantId: string,
  ) {
    return this.maps.removeVariant(member, id, variantId);
  }

  @Post('maps/:mapId/fog')
  @MasterOnly()
  @HttpCode(204)
  fog(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(fogSchema)) body: z.output<typeof fogSchema>,
  ) {
    return this.maps.fog(member, id, body);
  }

  @Post('maps/:mapId/markers')
  @MasterOnly()
  addMarker(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(markerSchema)) body: z.output<typeof markerSchema>,
  ) {
    return this.maps.addMarker(member, id, body);
  }

  @Patch('maps/:mapId/markers/:markerId')
  @MasterOnly()
  @HttpCode(204)
  updateMarker(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('markerId', ParseUUIDPipe) markerId: string,
    @Body(new ZodPipe(updateMarkerSchema)) body: z.output<typeof updateMarkerSchema>,
  ) {
    return this.maps.updateMarker(member, id, markerId, body);
  }

  @Post('maps/:mapId/markers/:markerId/give')
  @MasterOnly()
  @HttpCode(204)
  give(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('markerId', ParseUUIDPipe) markerId: string,
    @Body(new ZodPipe(giveItemSchema)) body: z.output<typeof giveItemSchema>,
  ) {
    return this.maps.give(member, id, markerId, body);
  }

  @Delete('maps/:mapId/markers/:markerId')
  @MasterOnly()
  @HttpCode(204)
  removeMarker(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('markerId', ParseUUIDPipe) markerId: string,
  ) {
    return this.maps.removeMarker(member, id, markerId);
  }

  @Post('maps/:mapId/tokens')
  @MasterOnly()
  addToken(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(tokenSchema)) body: z.output<typeof tokenSchema>,
  ) {
    return this.maps.addToken(member, id, body);
  }

  /** O jogador move o próprio token; o serviço confere. */
  @Patch('maps/:mapId/tokens/:tokenId')
  @HttpCode(204)
  moveToken(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
    @Body(new ZodPipe(updateTokenSchema)) body: z.output<typeof updateTokenSchema>,
  ) {
    return this.maps.moveToken(member, id, tokenId, body);
  }

  @Delete('maps/:mapId/tokens/:tokenId')
  @MasterOnly()
  @HttpCode(204)
  removeToken(
    @Member() member: Membership,
    @Param('mapId', ParseUUIDPipe) id: string,
    @Param('tokenId', ParseUUIDPipe) tokenId: string,
  ) {
    return this.maps.removeToken(member, id, tokenId);
  }

  @Post('map-folders')
  @MasterOnly()
  createFolder(@Member() member: Membership, @Body(new ZodPipe(folderSchema)) body: z.output<typeof folderSchema>) {
    return this.maps.createFolder(member, body.name);
  }

  @Delete('map-folders/:folderId')
  @MasterOnly()
  @HttpCode(204)
  removeFolder(@Member() member: Membership, @Param('folderId', ParseUUIDPipe) id: string) {
    return this.maps.removeFolder(member, id);
  }
}
