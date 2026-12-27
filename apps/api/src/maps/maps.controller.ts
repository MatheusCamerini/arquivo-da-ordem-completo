import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe,
  PayloadTooLargeException, Patch, Post, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import {
  folderSchema, fogSchema, markerSchema, MAX_UPLOAD_BYTES, updateMapSchema, updateMarkerSchema,
} from '@ordem/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MapsService } from './maps.service.js';

const uploadQuery = z.object({
  name: z.string().trim().min(1, 'Informe o nome do mapa').max(80),
  folderId: z.uuid().optional(),
});

/** Lido só depois das guardas: quem não é o mestre não consegue encher a memória. */
async function readBody(req: Request) {
  const chunks: Buffer[] = [];
  let size = 0;
  let tooBig = false;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_UPLOAD_BYTES) tooBig = true;
    else chunks.push(chunk);
  }
  if (tooBig) throw new PayloadTooLargeException('A imagem passa de 15 MB');
  if (!size) throw new BadRequestException('Nenhum arquivo recebido');
  return Buffer.concat(chunks);
}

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
    return this.maps.create(member, query.name, query.folderId ?? null, await readBody(req));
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
