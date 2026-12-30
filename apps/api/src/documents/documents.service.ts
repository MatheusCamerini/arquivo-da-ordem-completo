import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { emptySheet, type DocumentDto, type documentSchema, type DocumentSummaryDto, type MarkerItem, type SheetData } from '@ordem/shared';
import sharp from 'sharp';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { openMaps } from '../common/audience.js';
import { PrismaService } from '../common/prisma.service.js';
import { isRevealed } from '../maps/fog.js';

const MAX_DOCUMENTS = 200;
const IMAGES = ['jpeg', 'png', 'webp'];

@Injectable()
export class DocumentsService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  /**
   * O jogador lê só o que está ao alcance dele: item no inventário do próprio
   * personagem, ou item liberado num ponto que ele já descobriu.
   */
  private async reachable(m: Membership, id: string) {
    const own = await this.db.character.findMany({
      where: { campaignId: m.campaignId, kind: 'PC', ownerId: m.userId }, select: { data: true },
    });
    if (own.some((c) => ({ ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) }).gear.inventory.some((i) => i.docId === id))) return true;
    const markers = await this.db.mapMarker.findMany({
      where: { status: 'DISCOVERED', map: { campaignId: m.campaignId, ...openMaps(m.userId) } }, include: { map: true },
    });
    return markers.some((k) => isRevealed(k.map.fog, k.map, k.x, k.y)
      && (k.items as unknown as MarkerItem[]).some((i) => i.released && i.docId === id));
  }

  private async find(m: Membership, id: string) {
    const row = await this.db.campaignDocument.findUnique({
      where: { id }, select: { id: true, campaignId: true, title: true, body: true, mime: true, updatedAt: true },
    });
    if (!row || row.campaignId !== m.campaignId || (m.role !== 'MASTER' && !(await this.reachable(m, id)))) {
      throw new NotFoundException('Documento não encontrado');
    }
    return row;
  }

  list(m: Membership): Promise<DocumentSummaryDto[]> {
    return this.db.campaignDocument.findMany({
      where: { campaignId: m.campaignId }, select: { id: true, title: true }, orderBy: { title: 'asc' },
    });
  }

  async get(m: Membership, id: string): Promise<DocumentDto> {
    const row = await this.find(m, id);
    return {
      id: row.id, title: row.title, body: row.body,
      ...(row.mime ? { file: `/api/campaigns/${m.campaignId}/documents/${id}/file?v=${row.updatedAt.getTime()}`, fileType: row.mime } : {}),
    };
  }

  async file(m: Membership, id: string) {
    await this.find(m, id);
    const row = await this.db.campaignDocument.findUniqueOrThrow({ where: { id }, select: { mime: true, data: true } });
    if (!row.data) throw new NotFoundException('Este documento não tem arquivo');
    return { mime: row.mime, data: Buffer.from(row.data) };
  }

  async create(m: Membership, input: z.output<typeof documentSchema>) {
    if ((await this.db.campaignDocument.count({ where: { campaignId: m.campaignId } })) >= MAX_DOCUMENTS) {
      throw new BadRequestException(`Limite de ${MAX_DOCUMENTS} documentos por campanha`);
    }
    const { id } = await this.db.campaignDocument.create({ data: { campaignId: m.campaignId, ...input }, select: { id: true } });
    return { id };
  }

  async update(m: Membership, id: string, input: z.output<typeof documentSchema>) {
    await this.find(m, id);
    await this.db.campaignDocument.update({ where: { id }, data: input, select: { id: true } });
  }

  /** PDF é conferido pela assinatura; imagem é decodificada e regravada. */
  async attach(m: Membership, id: string, file: Buffer) {
    await this.find(m, id);
    let mime = 'application/pdf';
    let data = file;
    if (file.subarray(0, 5).toString('latin1') !== '%PDF-') {
      try {
        const input = sharp(file, { limitInputPixels: 40_000_000 });
        const { format } = await input.metadata();
        if (!format || !IMAGES.includes(format)) throw new Error('formato');
        data = await input.rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 }).toBuffer();
        mime = 'image/webp';
      } catch {
        throw new BadRequestException('Envie um PDF ou uma imagem JPG, PNG ou WebP');
      }
    }
    await this.db.campaignDocument.update({ where: { id }, data: { mime, data: new Uint8Array(data) }, select: { id: true } });
  }

  async detach(m: Membership, id: string) {
    await this.find(m, id);
    await this.db.campaignDocument.update({ where: { id }, data: { mime: '', data: null }, select: { id: true } });
  }

  async remove(m: Membership, id: string) {
    await this.find(m, id);
    await this.db.campaignDocument.delete({ where: { id }, select: { id: true } });
  }
}
