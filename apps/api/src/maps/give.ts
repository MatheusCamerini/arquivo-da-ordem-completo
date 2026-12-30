import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CATALOG } from '@ordem/rules';
import { emptySheet, type giveItemSchema, type MarkerItem, type SheetData } from '@ordem/shared';
import type { z } from 'zod';
import type { PrismaService } from '../common/prisma.service.js';
import type { Prisma } from '../generated/client.js';

const MAX_INVENTORY = 100;

/** Entrega e retirada do ponto numa só transação, para o item não duplicar nem sumir. */
export function giveItem(
  db: PrismaService, campaignId: string, mapId: string, markerId: string, input: z.output<typeof giveItemSchema>,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "MapMarker" WHERE "id" = ${markerId}::uuid FOR UPDATE`;
    const marker = await tx.mapMarker.findUnique({ where: { id: markerId } });
    if (marker?.mapId !== mapId) throw new NotFoundException('Marcador não encontrado');
    const items = marker.items as unknown as MarkerItem[];
    const item = items[input.index];
    if (!item || item.name !== input.name) throw new ConflictException('Os itens do ponto mudaram. Confira e tente de novo.');

    await tx.$queryRaw`SELECT 1 FROM "Character" WHERE "id" = ${input.characterId}::uuid FOR UPDATE`;
    const c = await tx.character.findUnique({ where: { id: input.characterId } });
    if (c?.campaignId !== campaignId || c.kind === 'THREAT') throw new BadRequestException('Ficha inválida');
    const sheet: SheetData = { ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) };
    const inventory = [...sheet.gear.inventory];

    const base = CATALOG.find((x) => x.id === item.catalogId);
    const notes = base ? '' : item.description.slice(0, 500);
    const same = inventory.findIndex((i) => i.name === item.name && (i.catalogId ?? null) === (base?.id ?? null)
      && !i.mods?.length && i.docId === item.docId && (base || i.notes === notes));
    if (same >= 0) inventory[same] = { ...inventory[same]!, quantity: Math.min(9999, inventory[same]!.quantity + 1) };
    else {
      if (inventory.length >= MAX_INVENTORY) throw new BadRequestException('O inventário desta ficha está cheio');
      inventory.push({
        category: base?.kind ?? 'geral', catalogId: base?.id ?? null, name: item.name, quantity: 1,
        spaces: base?.spaces ?? 1, rank: base?.rank ?? 0, mods: [], equipped: false, favorite: false, discount: false, notes, docId: item.docId,
      });
    }
    const data = { ...sheet, gear: { ...sheet.gear, inventory } };
    await tx.character.update({
      where: { id: c.id }, data: { data: data as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
    });
    if (input.take) {
      await tx.mapMarker.update({
        where: { id: markerId },
        data: { items: items.filter((_, i) => i !== input.index) as unknown as Prisma.InputJsonValue },
      });
    }
    return { marker, character: c };
  });
}
