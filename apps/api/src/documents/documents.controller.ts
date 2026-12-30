import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { documentSchema, MAX_DOCUMENT_BYTES } from '@ordem/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { readBody } from '../common/read-body.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DocumentsService } from './documents.service.js';

@Controller('api/campaigns/:campaignId/documents')
@UseGuards(SessionGuard, CampaignGuard)
export class DocumentsController {
  constructor(@Inject(DocumentsService) private readonly documents: DocumentsService) {}

  @Get()
  @MasterOnly()
  list(@Member() member: Membership) {
    return this.documents.list(member);
  }

  @Post()
  @MasterOnly()
  create(@Member() member: Membership, @Body(new ZodPipe(documentSchema)) body: z.output<typeof documentSchema>) {
    return this.documents.create(member, body);
  }

  @Get(':id')
  get(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.get(member, id);
  }

  @Get(':id/file')
  async file(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { mime, data } = await this.documents.file(member, id);
    // O leitor de PDF do navegador não abre sob a política restrita das páginas.
    res.removeHeader('Content-Security-Policy');
    res.set({ 'Content-Type': mime, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).send(data);
  }

  @Patch(':id')
  @MasterOnly()
  @HttpCode(204)
  update(
    @Member() member: Membership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(documentSchema)) body: z.output<typeof documentSchema>,
  ) {
    return this.documents.update(member, id, body);
  }

  @Post(':id/file')
  @MasterOnly()
  @HttpCode(204)
  async attach(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.documents.attach(member, id, await readBody(req, MAX_DOCUMENT_BYTES));
  }

  @Delete(':id/file')
  @MasterOnly()
  @HttpCode(204)
  detach(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.detach(member, id);
  }

  @Delete(':id')
  @MasterOnly()
  @HttpCode(204)
  remove(@Member() member: Membership, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.remove(member, id);
  }
}
