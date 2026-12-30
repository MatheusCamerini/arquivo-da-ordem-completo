import { readTokenStyle, tokenStyleSchema } from '@ordem/shared';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  defaultSettings, emptySheet, importCharacterSchema, markerItemSchema, markerNpcSchema, markerStatus,
  type RestoreDto,
} from '@ordem/shared';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { PrismaService } from '../common/prisma.service.js';
import type { Prisma } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { namer } from './names.js';
import { readZip } from './zip.js';

const MAX_UNPACKED = 200 * 1024 * 1024;
const id = z.uuid();
const count = z.number().int().min(-9999).max(9999);
const date = z.coerce.date();
const coordinate = z.number().int().min(0).max(10000);

/** O arquivo vem de fora: tudo é conferido antes de gravar. */
const backupSchema = z.object({
  format: z.literal('arquivo-da-ordem/campanha'),
  version: z.literal(1),
  campaign: z.object({ name: z.string().min(1).max(80), settings: z.record(z.string(), z.unknown()) }),
  members: z.array(z.object({ userId: id, name: z.string().max(80) })).max(100),
  characters: z.array(z.object({
    id, kind: z.enum(['PC', 'NPC', 'THREAT']), name: z.string().min(1).max(80), ownerId: id.nullable(),
    inCreation: z.boolean(), revealed: z.boolean(), sharedWith: z.array(id).max(20).default([]), publicInfo: z.string().max(5000),
    folder: z.string().max(200).default(''),
    conditions: z.array(z.string().max(40)).max(20).default([]),
    tokenStyle: tokenStyleSchema.catch(readTokenStyle({})).default(readTokenStyle({})),
    data: z.record(z.string(), z.unknown()),
    pv: count, pe: count, san: count, pvTemp: count, peTemp: count, sanTemp: count,
    createdAt: date, image: z.object({ url: z.string().max(500).startsWith('https://').nullable() }).nullable(),
    tokenImages: z.array(z.object({ id, name: z.string().max(40) })).max(8).default([]),
    /** Formato antigo, de quando só havia uma figura. */
    tokenImage: z.object({}).nullable().default(null),
  })).max(500),
  mapFolders: z.array(z.object({ id, name: z.string().max(80) })).max(30),
  maps: z.array(z.object({
    id, folderId: id.nullable(), name: z.string().min(1).max(80), visible: z.boolean(), onlyFor: z.array(id).max(20).default([]),
    width: z.number().int().min(1).max(3072), height: z.number().int().min(1).max(3072),
    cellSize: z.number().int().min(8).max(400), fog: z.string().max(10000).regex(/^[01]*$/), createdAt: date,
    variantId: id.nullable().default(null),
    variants: z.array(z.object({ id, name: z.string().min(1).max(40) })).max(6).default([]),
    markers: z.array(z.object({
      x: coordinate, y: coordinate, title: z.string().min(1).max(80),
      publicText: z.string().max(3000), secretText: z.string().max(3000), status: markerStatus,
      items: z.array(markerItemSchema).max(30), npcs: z.array(markerNpcSchema).max(20),
      portalMapId: id.nullable(), createdAt: date,
    })).max(200),
    tokens: z.array(z.object({ characterId: id, x: coordinate, y: coordinate, hidden: z.boolean() })).max(60),
  })).max(40),
  rules: z.array(z.object({
    title: z.string().max(200), body: z.string().max(20000), visible: z.boolean(), createdAt: date,
  })).max(200),
  rolls: z.array(z.object({
    characterId: id, authorId: id, byMaster: z.boolean(), secret: z.boolean(), label: z.string().max(300),
    total: z.number().int(), data: z.record(z.string(), z.unknown()), createdAt: date,
  })).max(1000),
  documents: z.array(z.object({
    id, title: z.string().min(1).max(120), body: z.string().max(20000), mime: z.enum(['', 'application/pdf', 'image/webp']), createdAt: date,
  })).max(200).default([]),
});

/** Os documentos ganham ids novos; os itens passam a apontar para eles. */
function relink<T extends { docId?: string }>(item: T, documents: Map<string, string>): T {
  return item.docId ? { ...item, docId: documents.get(item.docId) } : item;
}

/** Só aceita o WebP que o próprio site grava, do tamanho esperado. */
async function webp(data: Buffer, width?: number, height?: number) {
  const input = sharp(data, { limitInputPixels: 3072 * 3072 });
  const info = await input.metadata();
  const fits = width ? info.width === width && info.height === height : info.width! <= 640 && info.height! <= 640;
  if (info.format !== 'webp' || !fits) throw new BadRequestException('O backup tem uma imagem inválida');
  await input.stats(); // decodifica inteira
  return new Uint8Array(data);
}

@Injectable()
export class RestoreService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  /** Cria sempre uma campanha NOVA: nada do que existe é alterado. */
  async restore(userId: string, file: Buffer): Promise<RestoreDto> {
    let files: Map<string, Buffer>;
    let backup: z.output<typeof backupSchema>;
    try {
      files = readZip(file, MAX_UNPACKED);
      backup = backupSchema.parse(JSON.parse(files.get('campanha.json')!.toString('utf8')));
    } catch {
      throw new BadRequestException('Este arquivo não é um backup de campanha válido (use o ZIP baixado pelo site).');
    }
    const warnings: string[] = [];
    const campaignId = randomUUID();
    const ids = new Map<string, string>();
    for (const row of [...backup.characters, ...backup.characters.flatMap((c) => c.tokenImages), ...backup.maps, ...backup.mapFolders]) ids.set(row.id, randomUUID());

    // Só reaproveita jogadores que já dividem uma campanha com quem está restaurando.
    const known = await this.db.campaignMember.findMany({
      where: { campaign: { members: { some: { userId, role: 'MASTER' } } }, userId: { not: userId } },
      select: { userId: true },
    });
    const players = new Set(known.map((k) => k.userId));
    const wanted = new Set(backup.members.map((x) => x.userId).filter((x) => players.has(x)));

    const documentIds = new Map(backup.documents.map((d) => [d.id, randomUUID()]));
    const characters = backup.characters.map(({ image, tokenImage: _i, tokenImages: _l, tokenStyle, data, id: old, ownerId, conditions, sharedWith, ...c }) => {
      const parsed = importCharacterSchema.shape.sheet.safeParse({ ...emptySheet(), ...data });
      if (!parsed.success) warnings.push(`Ficha "${c.name}": há campos fora do formato; foram mantidos como estavam.`);
      const owner = ownerId && wanted.has(ownerId) ? ownerId : null;
      if (ownerId && !owner) {
        const name = backup.members.find((x) => x.userId === ownerId)?.name ?? 'um jogador';
        warnings.push(`Ficha "${c.name}" era de ${name}: escolha o dono depois de convidar.`);
      }
      const sheet = (parsed.success ? parsed.data : { ...emptySheet(), ...data }) as ReturnType<typeof emptySheet>;
      if (Array.isArray(sheet.gear?.inventory)) sheet.gear = { ...sheet.gear, inventory: sheet.gear.inventory.map((i) => relink(i, documentIds)) };
      return {
        ...c, id: ids.get(old)!, campaignId, ownerId: owner, conditions, tokenStyle: { ...tokenStyle, figure: (tokenStyle.figure && ids.get(tokenStyle.figure)) || null }, sharedWith: sharedWith.filter((x) => wanted.has(x)),
        data: sheet as unknown as Prisma.InputJsonValue,
      };
    });

    // Confere as imagens antes de gravar qualquer coisa. Os nomes seguem a ordem da gravação.
    const fileName = namer();
    for (const c of backup.characters) fileName('fichas', c.name, 'json');
    const mapImages = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const map of backup.maps) {
      const data = files.get(fileName('imagens/mapas', map.name, 'webp'));
      if (data) mapImages.set(map.id, await webp(data, map.width, map.height));
      else warnings.push(`Mapa "${map.name}": a imagem não está no arquivo; o mapa ficou de fora.`);
    }
    const variantImages = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const map of backup.maps) {
      for (const v of map.variants) {
        const data = files.get(fileName('imagens/versoes', `${map.name} - ${v.name}`, 'webp'));
        if (data && mapImages.has(map.id)) variantImages.set(v.id, await webp(data, map.width, map.height));
        else warnings.push(`Mapa "${map.name}": a versão "${v.name}" ficou de fora.`);
      }
    }
    const portraits: { characterId: string; data: Uint8Array<ArrayBuffer> | null; url: string | null }[] = [];
    for (const c of backup.characters) {
      if (!c.image) continue;
      if (c.image.url) portraits.push({ characterId: ids.get(c.id)!, data: null, url: c.image.url });
      else {
        const data = files.get(fileName('imagens/fichas', c.name, 'webp'));
        if (data) portraits.push({ characterId: ids.get(c.id)!, data: await webp(data), url: null });
      }
    }

    const figures: { id?: string; characterId: string; name?: string; data: Uint8Array<ArrayBuffer>; createdAt?: Date }[] = [];
    for (const c of backup.characters) {
      const characterId = ids.get(c.id)!;
      for (const [order, i] of c.tokenImages.entries()) {
        const data = files.get(fileName('imagens/tokens', `${c.name} - ${i.name}`, 'webp'));
        if (data) figures.push({ id: ids.get(i.id)!, characterId, name: i.name, data: await webp(data), createdAt: new Date(c.createdAt.getTime() + order) });
      }
      if (c.tokenImage && !c.tokenImages.length) {
        const data = files.get(fileName('imagens/tokens', c.name, 'webp'));
        if (data) figures.push({ characterId, data: await webp(data) });
      }
    }
    const documents: Prisma.CampaignDocumentCreateManyInput[] = [];
    for (const { id: old, mime, ...d } of backup.documents) {
      const raw = mime ? files.get(fileName('documentos', d.title, mime === 'application/pdf' ? 'pdf' : 'webp')) : undefined;
      let data: Uint8Array<ArrayBuffer> | null = null;
      if (raw && mime === 'application/pdf' && raw.subarray(0, 5).toString('latin1') === '%PDF-') data = new Uint8Array(raw);
      else if (raw && mime === 'image/webp' && (await sharp(raw).metadata()).format === 'webp') data = new Uint8Array(raw);
      if (mime && !data) warnings.push(`Documento "${d.title}": o arquivo anexado ficou de fora.`);
      documents.push({ ...d, id: documentIds.get(old)!, campaignId, mime: data ? mime : '', data });
    }

    const maps = backup.maps.filter((g) => mapImages.has(g.id));
    const mapIds = new Set(maps.map((g) => g.id));
    const folderIds = new Set(backup.mapFolders.map((f) => f.id));
    const characterIds = new Set(backup.characters.map((c) => c.id));
    const name = `${backup.campaign.name.slice(0, 66)} (restaurada)`;
    const settings = Object.fromEntries(Object.entries(defaultSettings).map(([key, value]) =>
      [key, typeof backup.campaign.settings[key] === typeof value ? backup.campaign.settings[key] : value]));

    await this.db.$transaction(async (tx) => {
      await tx.campaign.create({
        data: {
          id: campaignId, name, settings: settings as Prisma.InputJsonValue,
          members: { create: [{ userId, role: 'MASTER' }, ...[...wanted].map((x) => ({ userId: x, role: 'PLAYER' as const }))] },
        },
      });
      await tx.character.createMany({ data: characters });
      for (const p of portraits) await tx.characterImage.create({ data: p });
      for (const f of figures) await tx.characterTokenImage.create({ data: f });
      await tx.campaignDocument.createMany({ data: documents });
      await tx.mapFolder.createMany({ data: backup.mapFolders.map((f) => ({ id: ids.get(f.id)!, campaignId, name: f.name })) });
      for (const { id: old, folderId, fog, variantId, variants, onlyFor, markers: _m, tokens: _t, ...map } of maps) {
        const allowed = onlyFor.filter((x) => wanted.has(x));
        // Mapa restrito cujos jogadores não voltaram não pode ficar aberto a todos.
        if (onlyFor.length && !allowed.length && map.visible) {
          map.visible = false;
          warnings.push(`Mapa "${map.name}": era só de alguns jogadores; ficou escondido.`);
        }
        const kept = variants.filter((v) => variantImages.has(v.id)).map((v, i) => ({
          oldId: v.id, id: randomUUID(), name: v.name, data: variantImages.get(v.id)!,
          createdAt: new Date(map.createdAt.getTime() + i),
        }));
        const bytes = new Uint8Array(Math.ceil(map.width / map.cellSize) * Math.ceil(map.height / map.cellSize));
        bytes.forEach((_, i) => (bytes[i] = fog[i] === '1' ? 1 : 0));
        await tx.gameMap.create({
          data: {
            ...map, id: ids.get(old)!, campaignId, fog: bytes, onlyFor: allowed,
            folderId: folderId && folderIds.has(folderId) ? ids.get(folderId)! : null,
            image: { create: { data: mapImages.get(old)! } },
            variantId: kept.find((v) => v.oldId === variantId)?.id ?? null,
            variants: { create: kept.map(({ oldId: _o, ...v }) => v) },
          },
        });
      }
      // Marcadores e tokens depois: os portais apontam para outros mapas.
      for (const map of maps) {
        const mapId = ids.get(map.id)!;
        await tx.mapMarker.createMany({
          data: map.markers.map((k) => ({
            ...k, mapId,
            items: k.items.map((i) => relink(i, documentIds)),
            npcs: k.npcs.flatMap((n) => (characterIds.has(n.characterId) ? [{ ...n, characterId: ids.get(n.characterId)! }] : [])),
            portalMapId: k.portalMapId && mapIds.has(k.portalMapId) ? ids.get(k.portalMapId)! : null,
          })),
        });
        await tx.mapToken.createMany({
          data: map.tokens.filter((t) => characterIds.has(t.characterId))
            .map((t) => ({ ...t, mapId, characterId: ids.get(t.characterId)! })),
          skipDuplicates: true,
        });
      }
      await tx.campaignRule.createMany({ data: backup.rules.map((r) => ({ ...r, campaignId })) });
      await tx.diceRoll.createMany({
        data: backup.rolls.filter((r) => characterIds.has(r.characterId)).map((r) => ({
          ...r, campaignId, characterId: ids.get(r.characterId)!, data: r.data as Prisma.InputJsonValue,
        })),
      });
    }, { timeout: 60_000, maxWait: 10_000 });

    this.realtime.addMember(userId, campaignId, 'MASTER');
    for (const player of wanted) this.realtime.addMember(player, campaignId, 'PLAYER');
    return { id: campaignId, name, characters: characters.length, maps: maps.length, warnings };
  }
}
