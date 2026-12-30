import { Inject, Injectable } from '@nestjs/common';
import { emptySheet, type SheetData, type StorageDto } from '@ordem/shared';
import type { Writable } from 'node:stream';
import { PrismaService } from '../common/prisma.service.js';
import { namer } from './names.js';
import { zipWriter } from './zip.js';

/** Limite do banco no plano gratuito do Supabase. */
const DATABASE_LIMIT = 500 * 1024 * 1024;

const README = `CÓPIA DA CAMPANHA

fichas/         um JSON por ficha; importe na campanha (dá para escolher vários de uma vez)
imagens/        mapas originais e retratos
campanha.json   tudo junto: fichas, mapas, névoa, marcadores, tokens, regras e rolagens

Não há e-mails nem senhas neste arquivo, mas há os segredos do mestre: não envie aos jogadores.
`;

@Injectable()
export class BackupService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async storage(campaignId: string): Promise<StorageDto> {
    const [row] = await this.db.$queryRaw<{ database: bigint; maps: bigint; portraits: bigint; sheets: bigint }[]>`
      SELECT pg_database_size(current_database()) AS database,
        (SELECT coalesce(sum(octet_length(i."data")), 0) FROM "MapImage" i
          JOIN "GameMap" g ON g."id" = i."mapId" WHERE g."campaignId" = ${campaignId}::uuid)::bigint
        + (SELECT coalesce(sum(octet_length(v."data")), 0) FROM "MapVariant" v
          JOIN "GameMap" g ON g."id" = v."mapId" WHERE g."campaignId" = ${campaignId}::uuid)::bigint AS maps,
        (SELECT coalesce(sum(octet_length(i."data")), 0) FROM "CharacterImage" i
          JOIN "Character" c ON c."id" = i."characterId" WHERE c."campaignId" = ${campaignId}::uuid)::bigint AS portraits,
        (SELECT coalesce(sum(pg_column_size(c."data")), 0) FROM "Character" c
          WHERE c."campaignId" = ${campaignId}::uuid)::bigint AS sheets`;
    return {
      database: Number(row!.database), limit: DATABASE_LIMIT,
      maps: Number(row!.maps), portraits: Number(row!.portraits), sheets: Number(row!.sheets),
    };
  }

  async write(campaignId: string, out: Writable) {
    const zip = zipWriter(out);
    const where = { campaignId };
    const campaign = await this.db.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      include: { members: { include: { user: { select: { name: true } } } } },
    });
    const documents = await this.db.campaignDocument.findMany({
      where, orderBy: { createdAt: 'asc' }, select: { id: true, title: true, body: true, mime: true, createdAt: true },
    });
    const [characters, folders, maps, rules, rolls] = await Promise.all([
      this.db.character.findMany({ where, orderBy: { createdAt: 'asc' }, include: { image: { select: { url: true } }, tokenImages: { select: { id: true, name: true }, orderBy: { createdAt: 'asc' } } } }),
      this.db.mapFolder.findMany({ where }),
      this.db.gameMap.findMany({
        where, orderBy: { createdAt: 'asc' }, include: { markers: true, tokens: true, variants: { select: { id: true, name: true }, orderBy: { createdAt: 'asc' } } },
      }),
      this.db.campaignRule.findMany({ where }),
      this.db.diceRoll.findMany({ where, orderBy: { createdAt: 'asc' } }),
    ]);

    await zip.add('LEIA-ME.txt', README);
    await zip.add('campanha.json', JSON.stringify({
      format: 'arquivo-da-ordem/campanha', version: 1, exportedAt: new Date().toISOString(),
      campaign: { name: campaign.name, settings: campaign.settings },
      members: campaign.members.map((m) => ({ userId: m.userId, name: m.user.name, role: m.role })),
      characters,
      mapFolders: folders,
      maps: maps.map(({ fog, ...map }) => ({ ...map, fog: Array.from(fog).join('') })),
      rules,
      rolls,
      documents,
    }, null, 1));

    const fileName = namer();

    for (const c of characters) {
      const sheet: SheetData = { ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) };
      await zip.add(fileName('fichas', c.name, 'json'), JSON.stringify({
        format: 'arquivo-da-ordem/ficha', version: 1, exportedAt: new Date().toISOString(), name: c.name, kind: c.kind,
        vitals: {
          pv: { current: c.pv, temp: c.pvTemp }, pe: { current: c.pe, temp: c.peTemp }, san: { current: c.san, temp: c.sanTemp },
        },
        sheet,
      }, null, 2));
    }
    // Imagens uma a uma, para não carregar todas na memória.
    for (const map of maps) {
      const image = await this.db.mapImage.findUnique({ where: { mapId: map.id } });
      if (image) await zip.add(fileName('imagens/mapas', map.name, 'webp'), Buffer.from(image.data));
    }
    for (const map of maps) {
      for (const v of map.variants) {
        const row = await this.db.mapVariant.findUnique({ where: { id: v.id }, select: { data: true } });
        if (row) await zip.add(fileName('imagens/versoes', `${map.name} - ${v.name}`, 'webp'), Buffer.from(row.data));
      }
    }
    for (const c of characters) {
      const image = await this.db.characterImage.findUnique({ where: { characterId: c.id }, select: { data: true } });
      if (image?.data) await zip.add(fileName('imagens/fichas', c.name, 'webp'), Buffer.from(image.data));
    }
    for (const c of characters) {
      for (const i of c.tokenImages) {
        const row = await this.db.characterTokenImage.findUnique({ where: { id: i.id }, select: { data: true } });
        if (row) await zip.add(fileName('imagens/tokens', `${c.name} - ${i.name}`, 'webp'), Buffer.from(row.data));
      }
    }
    for (const d of documents) {
      if (!d.mime) continue;
      const row = await this.db.campaignDocument.findUnique({ where: { id: d.id }, select: { data: true } });
      if (row?.data) await zip.add(fileName('documentos', d.title, d.mime === 'application/pdf' ? 'pdf' : 'webp'), Buffer.from(row.data));
    }
    await zip.end();
  }
}
