import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { readTokenStyle, type TokenDto, type tokenSchema, type updateTokenSchema } from '@ordem/shared';
import type { z } from 'zod';
import { sees } from '../common/audience.js';
import { portraitOf, portraitSelect } from '../characters/portrait.js';
import type { Membership } from '../campaigns/campaign.guard.js';
import type { PrismaService } from '../common/prisma.service.js';
import type { GameMap } from '../generated/client.js';
import { isRevealed } from './fog.js';

const MAX_TOKENS = 60;
const include = {
  character: {
    select: { id: true, campaignId: true, name: true, kind: true, ownerId: true, revealed: true, sharedWith: true, conditions: true, tokenStyle: true, image: portraitSelect, tokenImages: { select: { id: true, name: true, updatedAt: true }, orderBy: { createdAt: 'asc' } } },
  },
} as const;

async function playersMay(db: PrismaService, campaignId: string) {
  const c = await db.campaign.findUniqueOrThrow({ where: { id: campaignId }, select: { settings: true } });
  return (c.settings as { playersMoveTokens?: boolean }).playersMoveTokens !== false;
}

/**
 * Jogador vê o próprio token e, dos outros, só os não escondidos que estejam em
 * área revelada. Retrato e acesso à ficha seguem a permissão da própria ficha.
 */
export async function listTokens(db: PrismaService, m: Membership, map: GameMap): Promise<TokenDto[]> {
  const rows = await db.mapToken.findMany({ where: { mapId: map.id }, include, orderBy: { id: 'asc' } });
  const master = m.role === 'MASTER';
  const free = master || (await playersMay(db, m.campaignId));
  return rows.flatMap((t) => {
    const c = t.character;
    const own = c.kind === 'PC' && c.ownerId === m.userId;
    if (!master && (t.hidden || (!own && !isRevealed(map.fog, map, t.x, t.y)))) return [];
    const open = master || own || sees(c, m.userId);
    const style = readTokenStyle(c.tokenStyle);
    const link = (i: { id: string; updatedAt: Date }) => `/api/campaigns/${m.campaignId}/maps/${map.id}/tokens/${t.id}/image?f=${i.id}&v=${i.updatedAt.getTime()}`;
    const current = c.tokenImages.find((i) => i.id === style.figure) ?? c.tokenImages[0];
    // Padrão ("sem moldura"): a foto da ficha é o próprio token, então quem vê o token vê a foto.
    const plain = style.art === 'retrato' && style.frame === 'auto' && c.image;
    const sheetFigure = plain ? (c.image!.url ?? `/api/campaigns/${m.campaignId}/maps/${map.id}/tokens/${t.id}/image?v=s${c.image!.updatedAt.getTime()}`) : undefined;
    return [{
      id: t.id, name: c.name, x: t.x, y: t.y, npc: c.kind !== 'PC',
      movable: master || (own && free),
      style: { ...style, figure: current?.id ?? null },
      editable: master || own,
      ...(sheetFigure ? { sheetFigure } : {}),
      // Servida pelo próprio token: quem vê o token vê a figura, sem abrir a ficha.
      ...(current && (style.art === 'figura' || master || own) ? { figure: link(current) } : {}),
      // As outras versões podem ser surpresa: só quem muda o token as recebe.
      ...(master || own ? { figures: c.tokenImages.map((i) => ({ id: i.id, name: i.name, url: link(i) })) } : {}),
      ...(open ? { characterId: c.id, portrait: portraitOf(c), conditions: c.conditions as string[] } : {}),
      ...(master ? { hidden: t.hidden } : {}),
    }];
  });
}

const inside = (map: GameMap, x: number, y: number) => {
  if (x >= map.width || y >= map.height) throw new BadRequestException('Fora do mapa');
};

export async function addToken(db: PrismaService, map: GameMap, input: z.output<typeof tokenSchema>) {
  inside(map, input.x, input.y);
  const c = await db.character.findUnique({ where: { id: input.characterId } });
  if (c?.campaignId !== map.campaignId) throw new BadRequestException('Ficha inválida');
  if ((await db.mapToken.count({ where: { mapId: map.id } })) >= MAX_TOKENS) {
    throw new BadRequestException('Limite de tokens neste mapa');
  }
  if (await db.mapToken.findUnique({ where: { mapId_characterId: { mapId: map.id, characterId: c.id } } })) {
    throw new ConflictException('Essa ficha já está no mapa');
  }
  const row = await db.mapToken.create({
    data: { mapId: map.id, characterId: c.id, x: input.x, y: input.y, hidden: input.hidden ?? c.kind !== 'PC' },
  });
  return { token: row, id: row.id };
}

/** O mapa já foi conferido: se o jogador chegou aqui, ele está visível. */
export async function moveToken(
  db: PrismaService, m: Membership, map: GameMap, tokenId: string, input: z.output<typeof updateTokenSchema>,
) {
  const before = (await listTokens(db, m, map)).find((t) => t.id === tokenId);
  if (!before) throw new NotFoundException('Token não encontrado');
  const x = input.x ?? before.x;
  const y = input.y ?? before.y;
  inside(map, x, y);
  if (m.role !== 'MASTER') {
    if (input.hidden !== undefined) throw new ForbiddenException('Apenas o mestre pode fazer isso');
    if (!before.movable) throw new ForbiddenException('Você não pode mover este token');
    if (!isRevealed(map.fog, map, x, y)) throw new ForbiddenException('Só dá para ir até uma área revelada');
  }
  const old = await db.mapToken.findUniqueOrThrow({ where: { id: tokenId } });
  const after = await db.mapToken.update({ where: { id: tokenId }, data: { x, y, hidden: input.hidden } });
  return !old.hidden || !after.hidden;
}
