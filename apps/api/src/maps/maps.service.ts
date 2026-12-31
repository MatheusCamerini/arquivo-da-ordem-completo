import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  fogSchema, giveItemSchema, MapDto, MapListDto, MapSummaryDto, MarkerDto, MarkerItem, MarkerNpcDto, markerSchema,
  tokenSchema, updateMapSchema, updateMarkerSchema, updateTokenSchema,
} from '@ordem/shared';
import sharp from 'sharp';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { mapOpen, openMaps, sees } from '../common/audience.js';
import { portraitOf, portraitSelect } from '../characters/portrait.js';
import { PrismaService } from '../common/prisma.service.js';
import type { GameMap, MapMarker, Prisma } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { gridOf, isRevealed, mask } from './fog.js';
import { giveItem } from './give.js';
import { addToken, listTokens, moveToken } from './tokens.js';

type NpcLink = { characterId: string; released: boolean };
const MAX_MAPS = 40;
const MAX_FOLDERS = 30;
const MAX_MARKERS = 200;
const MAX_VARIANTS = 6;
const MAX_SIDE = 3072; // limita a memória usada ao aplicar a névoa
const FORMATS = ['jpeg', 'png', 'webp'];

sharp.cache(false);
sharp.concurrency(1);

@Injectable()
export class MapsService {
  /** Última imagem mascarada de cada mapa, para não recalcular a cada jogador. */
  private readonly masked = new Map<string, { version: number; data: Promise<Buffer> }>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  /** Uma imagem grande por vez, para caber na memória do plano gratuito. */
  private oneAtATime<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job);
    this.queue = next.catch(() => {});
    return next;
  }

  /** Mapa de outra campanha, ou oculto para o jogador, é 404. */
  private async find(m: Membership, id: string, db: Prisma.TransactionClient = this.db): Promise<GameMap> {
    const map = await db.gameMap.findUnique({ where: { id } });
    if (!map || map.campaignId !== m.campaignId || (m.role !== 'MASTER' && !mapOpen(map, m.userId))) {
      throw new NotFoundException('Mapa não encontrado');
    }
    return map;
  }

  private summary(map: GameMap, m: Membership): MapSummaryDto {
    const { id, name, width, height, version } = map;
    const base = { id, name, width, height, version };
    return m.role === 'MASTER' ? { ...base, visible: map.visible, onlyFor: map.onlyFor, folderId: map.folderId } : base;
  }

  /** Fichas citadas nos marcadores, sempre limitadas à campanha. */
  private async npcsOf(m: Membership, rows: MapMarker[]) {
    const ids = [...new Set(rows.flatMap((r) => (r.npcs as unknown as NpcLink[]).map((n) => n.characterId)))];
    const found = await this.db.character.findMany({
      where: { campaignId: m.campaignId, id: { in: ids } },
      select: { id: true, campaignId: true, name: true, revealed: true, sharedWith: true, publicInfo: true, image: portraitSelect },
    });
    return new Map(found.map((c) => [c.id, c]));
  }

  /**
   * Liberado no marcador: o jogador vê o nome. Retrato e texto só com a ficha
   * revelada. Fichas excluídas simplesmente somem da lista.
   */
  private npcList(row: MapMarker, m: Membership, known: Awaited<ReturnType<MapsService['npcsOf']>>) {
    return (row.npcs as unknown as NpcLink[]).flatMap(({ characterId, released }): MarkerNpcDto[] => {
      const c = known.get(characterId);
      if (!c) return [];
      const open = { characterId, portrait: portraitOf(c), publicInfo: c.publicInfo };
      if (m.role === 'MASTER') return [{ name: c.name, ...open, released, revealed: c.revealed }];
      if (!released) return [];
      return [{ name: c.name, ...(sees(c, m.userId) ? open : {}) }];
    });
  }

  /** Destinos dos portais; o jogador só conhece os mapas já mostrados. */
  private async portalsOf(m: Membership, rows: MapMarker[]) {
    const ids = rows.flatMap((r) => r.portalMapId ?? []);
    const found = await this.db.gameMap.findMany({
      where: { campaignId: m.campaignId, id: { in: ids }, ...(m.role === 'MASTER' ? {} : openMaps(m.userId)) },
      select: { id: true, name: true, visible: true },
    });
    return new Map(found.map((g) => [g.id, { mapId: g.id, name: g.name, ...(m.role === 'MASTER' ? { visible: g.visible } : {}) }]));
  }

  private marker(
    row: MapMarker, m: Membership, known: Awaited<ReturnType<MapsService['npcsOf']>>,
    portals: Awaited<ReturnType<MapsService['portalsOf']>>,
  ): MarkerDto {
    const items = row.items as unknown as MarkerItem[];
    const { id, x, y, title, status, publicText, secretText } = row;
    const npcs = this.npcList(row, m, known);
    const portal = row.portalMapId ? portals.get(row.portalMapId) : undefined;
    if (m.role === 'MASTER') return { id, x, y, title, status, publicText, secretText, items, npcs, portal };
    if (status !== 'DISCOVERED') return { id, x, y, title, status };
    return {
      id, x, y, title, status, publicText, npcs, portal,
      items: items.filter((i) => i.released).map(({ name, description, docId }) => ({ name, description, docId })),
    };
  }

  async list(m: Membership): Promise<MapListDto> {
    const master = m.role === 'MASTER';
    const maps = await this.db.gameMap.findMany({
      where: { campaignId: m.campaignId, ...(master ? {} : openMaps(m.userId)) },
      orderBy: { createdAt: 'asc' },
    });
    // Nomes de pastas podem estragar surpresas: só o mestre recebe.
    const folders = master
      ? await this.db.mapFolder.findMany({
          where: { campaignId: m.campaignId },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        })
      : [];
    return { folders, maps: maps.map((map) => this.summary(map, m)) };
  }

  async get(m: Membership, id: string): Promise<MapDto> {
    const map = await this.find(m, id);
    const rows = await this.db.mapMarker.findMany({ where: { mapId: id }, orderBy: { createdAt: 'asc' } });
    const master = m.role === 'MASTER';
    // Jogador: só marcadores liberados E em área já revelada.
    const markers = rows.filter((r) => master || (r.status !== 'HIDDEN' && isRevealed(map.fog, map, r.x, r.y)));
    const known = await this.npcsOf(m, markers);
    const portals = await this.portalsOf(m, markers);
    return {
      ...this.summary(map, m),
      cellSize: map.cellSize,
      ...gridOf(map),
      ...(master ? { fog: Array.from(map.fog).join('') } : {}),
      markers: markers.map((r) => this.marker(r, m, known, portals)),
      tokens: await listTokens(this.db, m, map),
      ...(master ? {
        variantId: map.variantId,
        variants: await this.db.mapVariant.findMany({ where: { mapId: id }, select: { id: true, name: true }, orderBy: { createdAt: 'asc' } }),
      } : {}),
    };
  }

  private async assertFolder(m: Membership, folderId: string | null | undefined) {
    if (!folderId) return;
    const folder = await this.db.mapFolder.findUnique({ where: { id: folderId } });
    if (folder?.campaignId !== m.campaignId) throw new BadRequestException('Pasta inválida');
  }

  /** O arquivo é sempre decodificado e regravado: nada do original é guardado. */
  private encode(file: Buffer, size?: { width: number; height: number }) {
    return this.oneAtATime(async () => {
      let out;
      try {
        const input = sharp(file, { limitInputPixels: 40_000_000 });
        const meta = await input.metadata();
        if (!meta.format || !FORMATS.includes(meta.format)) throw new Error('formato');
        if (size) {
          // Proporção diferente deslocaria os marcadores.
          const turned = (meta.orientation ?? 1) > 4;
          const ratio = turned ? meta.height! / meta.width! : meta.width! / meta.height!;
          if (Math.abs(ratio / (size.width / size.height) - 1) > 0.02) throw new RangeError();
        }
        out = await input
          .rotate()
          .resize(size ? { ...size, fit: 'fill' } : { width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
          .flatten({ background: '#000' })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true });
      } catch (e) {
        if (e instanceof RangeError) {
          throw new BadRequestException(`A versão precisa ter o mesmo formato do mapa (${size!.width} × ${size!.height}), senão os marcadores saem do lugar`);
        }
        throw new BadRequestException('Envie uma imagem JPG, PNG ou WebP válida (até 40 megapixels)');
      }
      return out;
    });
  }

  async addVariant(m: Membership, mapId: string, name: string, file: Buffer) {
    const map = await this.find(m, mapId);
    if ((await this.db.mapVariant.count({ where: { mapId } })) >= MAX_VARIANTS) {
      throw new BadRequestException(`Limite de ${MAX_VARIANTS} versões por mapa`);
    }
    const image = await this.encode(file, { width: map.width, height: map.height });
    const { id } = await this.db.mapVariant.create({ data: { mapId, name, data: new Uint8Array(image.data) }, select: { id: true } });
    this.realtime.mapChanged(m.campaignId, mapId, false);
    return { id };
  }

  private async showImage(m: Membership, map: GameMap, variantId: string | null) {
    await this.db.gameMap.update({ where: { id: map.id }, data: { variantId, version: { increment: 1 } } });
    this.realtime.mapChanged(m.campaignId, map.id, map.visible);
  }

  async useVariant(m: Membership, mapId: string, variantId: string | null) {
    const map = await this.find(m, mapId);
    if (variantId && !(await this.db.mapVariant.count({ where: { id: variantId, mapId } }))) {
      throw new NotFoundException('Versão não encontrada');
    }
    await this.showImage(m, map, variantId);
  }

  async removeVariant(m: Membership, mapId: string, variantId: string) {
    const map = await this.find(m, mapId);
    const { count } = await this.db.mapVariant.deleteMany({ where: { id: variantId, mapId } });
    if (!count) throw new NotFoundException('Versão não encontrada');
    if (map.variantId === variantId) await this.showImage(m, map, null);
    else this.realtime.mapChanged(m.campaignId, mapId, false);
  }

  async create(m: Membership, name: string, folderId: string | null, file: Buffer) {
    await this.assertFolder(m, folderId);
    if ((await this.db.gameMap.count({ where: { campaignId: m.campaignId } })) >= MAX_MAPS) {
      throw new BadRequestException(`Limite de ${MAX_MAPS} mapas por campanha`);
    }
    const image = await this.encode(file);
    const { width, height } = image.info;
    const cellSize = Math.max(8, Math.ceil(Math.max(width, height) / 48));
    const { cols, rows } = gridOf({ width, height, cellSize });
    const map = await this.db.gameMap.create({
      data: {
        campaignId: m.campaignId, folderId, name, width, height, cellSize,
        fog: new Uint8Array(cols * rows),
        image: { create: { data: new Uint8Array(image.data) } },
      },
    });
    this.realtime.mapChanged(m.campaignId, map.id, false);
    return { id: map.id };
  }

  async update(m: Membership, id: string, input: z.output<typeof updateMapSchema>) {
    const before = await this.find(m, id);
    await this.assertFolder(m, input.folderId);
    if (input.onlyFor?.length) {
      const found = await this.db.campaignMember.count({ where: { campaignId: m.campaignId, role: 'PLAYER', userId: { in: input.onlyFor } } });
      if (found !== new Set(input.onlyFor).size) throw new BadRequestException('Jogador desconhecido nesta campanha');
    }
    const after = await this.db.gameMap.update({
      where: { id },
      data: { ...input, version: { increment: 1 } },
    });
    this.realtime.mapChanged(m.campaignId, id, before.visible || after.visible);
  }

  async remove(m: Membership, id: string) {
    const map = await this.find(m, id);
    await this.db.gameMap.delete({ where: { id } });
    this.masked.delete(id);
    this.realtime.mapChanged(m.campaignId, id, map.visible);
  }

  async fog(m: Membership, id: string, input: z.output<typeof fogSchema>) {
    const map = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "GameMap" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const map = await this.find(m, id, tx);
      const { cols, rows } = gridOf(map);
      const fog = new Uint8Array(map.fog);
      const value = input.reveal ? 1 : 0;
      if (input.all) fog.fill(value);
      else {
        const right = Math.min(cols, input.x! + input.w!);
        for (let row = input.y!; row < Math.min(rows, input.y! + input.h!); row++) {
          if (input.x! < right) fog.fill(value, row * cols + input.x!, row * cols + right);
        }
      }
      return tx.gameMap.update({ where: { id }, data: { fog, version: { increment: 1 } } });
    });
    this.realtime.mapChanged(m.campaignId, id, map.visible);
  }

  /** O jogador nunca recebe o original: as áreas escondidas saem pretas do servidor. */
  async image(m: Membership, id: string): Promise<Buffer> {
    const map = await this.find(m, id);
    const load = async () => {
      const row = map.variantId
        ? await this.db.mapVariant.findUniqueOrThrow({ where: { id: map.variantId }, select: { data: true } })
        : await this.db.mapImage.findUniqueOrThrow({ where: { mapId: id } });
      return Buffer.from(row.data);
    };
    if (m.role === 'MASTER') return load();
    const cached = this.masked.get(id);
    if (cached?.version === map.version) return cached.data;
    const data = this.oneAtATime(async () => {
      const raw = await sharp(await load()).removeAlpha().toColourspace('srgb').raw().toBuffer();
      const pixels = mask(raw, map.fog, map);
      return sharp(pixels, { raw: { width: map.width, height: map.height, channels: 3 } })
        .webp({ quality: 80 })
        .toBuffer();
    });
    this.masked.delete(id);
    this.masked.set(id, { version: map.version, data });
    if (this.masked.size > 6) this.masked.delete(this.masked.keys().next().value!);
    data.catch(() => this.masked.delete(id));
    return data;
  }

  private assertInside(map: GameMap, x: number, y: number) {
    if (x >= map.width || y >= map.height) throw new BadRequestException('Marcador fora do mapa');
  }

  private async assertNpcs(m: Membership, links: NpcLink[] | undefined) {
    if (!links?.length) return;
    const ids = [...new Set(links.map((n) => n.characterId))];
    const count = await this.db.character.count({
      where: { campaignId: m.campaignId, id: { in: ids }, kind: { in: ['NPC', 'THREAT'] } },
    });
    if (ids.length !== links.length || count !== ids.length) throw new BadRequestException('NPC inválido neste marcador');
  }

  private async assertPortal(m: Membership, mapId: string, target: string | null | undefined) {
    if (!target) return;
    const map = await this.db.gameMap.findUnique({ where: { id: target }, select: { campaignId: true } });
    if (target === mapId || map?.campaignId !== m.campaignId) throw new BadRequestException('Destino do portal inválido');
  }

  async addToken(m: Membership, mapId: string, input: z.output<typeof tokenSchema>) {
    const map = await this.find(m, mapId);
    const { token, id } = await addToken(this.db, map, input);
    this.realtime.mapChanged(m.campaignId, mapId, map.visible && !token.hidden);
    return { id };
  }

  async moveToken(m: Membership, mapId: string, tokenId: string, input: z.output<typeof updateTokenSchema>) {
    const map = await this.find(m, mapId);
    const seen = await moveToken(this.db, m, map, tokenId, input);
    this.realtime.mapChanged(m.campaignId, mapId, map.visible && seen);
  }

  /** Sem ser dono nem mestre, só sai a figura em uso. */
  async tokenImage(m: Membership, mapId: string, tokenId: string, imageId: string | undefined) {
    const map = await this.find(m, mapId);
    const token = (await listTokens(this.db, m, map)).find((t) => t.id === tokenId);
    // Sem versão pedida e com a foto da ficha em uso: é ela, com as sobras transparentes aparadas.
    if (!imageId && token?.sheetFigure) {
      const sheet = await this.db.mapToken.findUniqueOrThrow({
        where: { id: tokenId }, select: { character: { select: { image: { select: { data: true } } } } },
      });
      const data = sheet.character.image?.data;
      if (!data) throw new NotFoundException('Figura não encontrada');
      return sharp(Buffer.from(data)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).toBuffer()
        .catch(() => Buffer.from(data));
    }
    const wanted = imageId ?? token?.style.figure;
    if (!token || !wanted || (!token.editable && (wanted !== token.style.figure || !token.figure))) {
      throw new NotFoundException('Figura não encontrada');
    }
    const row = await this.db.characterTokenImage.findFirst({
      where: { id: wanted, character: { tokens: { some: { id: tokenId } } } }, select: { data: true },
    });
    if (!row) throw new NotFoundException('Figura não encontrada');
    return Buffer.from(row.data);
  }

  async removeToken(m: Membership, mapId: string, tokenId: string) {
    const map = await this.find(m, mapId);
    const { count } = await this.db.mapToken.deleteMany({ where: { id: tokenId, mapId } });
    if (!count) throw new NotFoundException('Token não encontrado');
    this.realtime.mapChanged(m.campaignId, mapId, map.visible);
  }

  async addMarker(m: Membership, mapId: string, input: z.output<typeof markerSchema>) {
    const map = await this.find(m, mapId);
    this.assertInside(map, input.x, input.y);
    await this.assertNpcs(m, input.npcs);
    await this.assertPortal(m, mapId, input.portalMapId);
    if ((await this.db.mapMarker.count({ where: { mapId } })) >= MAX_MARKERS) {
      throw new BadRequestException('Limite de marcadores neste mapa');
    }
    const row = await this.db.mapMarker.create({ data: { mapId, ...input } });
    this.realtime.mapChanged(m.campaignId, mapId, map.visible && input.status !== 'HIDDEN');
    return { id: row.id };
  }

  private async findMarker(mapId: string, markerId: string) {
    const row = await this.db.mapMarker.findUnique({ where: { id: markerId } });
    if (row?.mapId !== mapId) throw new NotFoundException('Marcador não encontrado');
    return row;
  }

  async updateMarker(m: Membership, mapId: string, markerId: string, input: z.output<typeof updateMarkerSchema>) {
    const map = await this.find(m, mapId);
    const before = await this.findMarker(mapId, markerId);
    this.assertInside(map, input.x ?? before.x, input.y ?? before.y);
    await this.assertNpcs(m, input.npcs);
    await this.assertPortal(m, mapId, input.portalMapId);
    const after = await this.db.mapMarker.update({ where: { id: markerId }, data: input });
    const playersToo = map.visible && (before.status !== 'HIDDEN' || after.status !== 'HIDDEN');
    this.realtime.mapChanged(m.campaignId, mapId, playersToo);
  }

  async give(m: Membership, mapId: string, markerId: string, input: z.output<typeof giveItemSchema>) {
    const map = await this.find(m, mapId);
    const { marker, character } = await giveItem(this.db, m.campaignId, mapId, markerId, input);
    this.realtime.characterChanged(m.campaignId, character.id, character.ownerId, false);
    this.realtime.mapChanged(m.campaignId, mapId, map.visible && marker.status !== 'HIDDEN');
  }

  async removeMarker(m: Membership, mapId: string, markerId: string) {
    const map = await this.find(m, mapId);
    const row = await this.findMarker(mapId, markerId);
    await this.db.mapMarker.delete({ where: { id: markerId } });
    this.realtime.mapChanged(m.campaignId, mapId, map.visible && row.status !== 'HIDDEN');
  }

  async createFolder(m: Membership, name: string) {
    if ((await this.db.mapFolder.count({ where: { campaignId: m.campaignId } })) >= MAX_FOLDERS) {
      throw new BadRequestException('Limite de pastas nesta campanha');
    }
    const folder = await this.db.mapFolder.create({ data: { campaignId: m.campaignId, name } });
    this.realtime.mapChanged(m.campaignId, folder.id, false);
    return { id: folder.id };
  }

  async removeFolder(m: Membership, id: string) {
    const { count } = await this.db.mapFolder.deleteMany({ where: { id, campaignId: m.campaignId } });
    if (!count) throw new NotFoundException('Pasta não encontrada');
    this.realtime.mapChanged(m.campaignId, id, false);
  }
}
