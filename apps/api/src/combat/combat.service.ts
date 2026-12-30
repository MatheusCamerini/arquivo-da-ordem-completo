import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { compute, parseAttackTest, rollTest } from '@ordem/rules';
import { emptySheet, type CombatDto, type combatEntrySchema, type SheetData } from '@ordem/shared';
import { randomInt, randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { sees } from '../common/audience.js';
import { portraitOf, portraitSelect } from '../characters/portrait.js';
import { PrismaService } from '../common/prisma.service.js';
import { Prisma, type Character } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

interface Entry {
  id: string; characterId: string; enemy: boolean; hidden: boolean; surprised: boolean;
  total: number | null; tie: number; test: string;
}
interface Combat { round: number; turn: string | null; entries: Entry[] }
const rng = (faces: number) => randomInt(1, faces + 1);

/** Maiores agem primeiro (p. 83); quem ainda não rolou fica no fim. */
const ordered = (entries: Entry[]) =>
  [...entries].sort((a, b) => (b.total ?? -1000) - (a.total ?? -1000) || b.tie - a.tie);

function initiativeOf(c: Character, entry: Entry) {
  if (c.kind === 'THREAT') {
    const parsed = parseAttackTest(entry.test) ?? { dice: 1, bonus: 0 };
    return { attribute: parsed.dice, mod: 0, bonus: parsed.bonus };
  }
  const sheet: SheetData = { ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) };
  const skill = compute(sheet.build, sheet.gear.inventory).skills.find((s) => s.key === 'iniciativa')!;
  return { attribute: sheet.build.attributes.agi, mod: skill.penalty, bonus: skill.bonus };
}

/** Empatados rolam entre si para desempatar (p. 83). Inimigos contam como um só. */
function breakTies(entries: Entry[]) {
  const groupOf = (e: Entry) => (e.enemy ? `inimigos:${e.total}` : e.id);
  const byTotal = new Map<number, Set<string>>();
  for (const e of entries) if (e.total !== null) byTotal.set(e.total, (byTotal.get(e.total) ?? new Set()).add(groupOf(e)));
  for (const [total, groups] of byTotal) {
    const members = entries.filter((e) => e.total === total);
    if (groups.size < 2 || members.every((e) => e.tie)) continue;
    const used = new Set<number>();
    for (const group of groups) {
      let value = 0;
      for (let i = 0; i < 100 && (!value || used.has(value)); i++) value = rng(20);
      used.add(value);
      for (const e of members) if (groupOf(e) === group) e.tie = value;
    }
  }
}

@Injectable()
export class CombatService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  private async characters(campaignId: string, ids: string[]) {
    const rows = await this.db.character.findMany({
      where: { campaignId, id: { in: ids } }, include: { image: portraitSelect },
    });
    return new Map(rows.map((c) => [c.id, c]));
  }

  async get(m: Membership): Promise<{ combat: CombatDto | null }> {
    const { combat } = await this.db.campaign.findUniqueOrThrow({ where: { id: m.campaignId }, select: { combat: true } });
    const state = combat as unknown as Combat | null;
    if (!state) return { combat: null };
    const known = await this.characters(m.campaignId, state.entries.map((e) => e.characterId));
    const master = m.role === 'MASTER';
    const entries = ordered(state.entries).flatMap((e) => {
      const c = known.get(e.characterId);
      if (!c || (!master && e.hidden)) return [];
      const mine = c.kind === 'PC' && c.ownerId === m.userId;
      const open = master || mine || sees(c, m.userId);
      // Ficha de NPC não revelada: o jogador não recebe nem o nome.
      const named = open || c.kind === 'PC';
      return [{
        id: e.id, name: named ? c.name : 'Desconhecido', total: e.total, surprised: e.surprised,
        current: state.turn === e.id, mine,
        ...(open ? { portrait: portraitOf(c), conditions: c.conditions as string[] } : {}),
        ...(master ? { characterId: c.id, hidden: e.hidden, enemy: e.enemy, test: e.test } : {}),
      }];
    });
    return { combat: { round: state.round, entries } };
  }

  /** Lê, altera e grava o combate com a campanha travada. */
  private async change(m: Membership, edit: (state: Combat | null, tx: Prisma.TransactionClient) => Promise<Combat | null> | Combat | null) {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Campaign" WHERE "id" = ${m.campaignId}::uuid FOR UPDATE`;
      const { combat } = await tx.campaign.findUniqueOrThrow({ where: { id: m.campaignId }, select: { combat: true } });
      const next = await edit(combat as unknown as Combat | null, tx);
      await tx.campaign.update({
        where: { id: m.campaignId },
        data: { combat: next ? (next as unknown as Prisma.InputJsonValue) : Prisma.DbNull },
      });
    });
    this.realtime.combatChanged(m.campaignId);
  }

  private require(state: Combat | null): Combat {
    if (!state) throw new NotFoundException('Não há combate em andamento');
    return state;
  }

  /** Começa o combate ou acrescenta quem entrou depois. */
  add(m: Membership, ids: string[]) {
    return this.change(m, async (state, tx) => {
      const next = state ?? { round: 1, turn: null, entries: [] };
      const rows = await tx.character.findMany({ where: { campaignId: m.campaignId, id: { in: ids } } });
      if (rows.length !== new Set(ids).size) throw new BadRequestException('Ficha inválida');
      for (const c of rows) {
        if (next.entries.some((e) => e.characterId === c.id)) continue;
        next.entries.push({
          id: randomUUID(), characterId: c.id, enemy: c.kind !== 'PC', hidden: false, surprised: false,
          total: null, tie: 0, test: c.kind === 'THREAT' ? '1d20' : '',
        });
      }
      if (next.entries.length > 40) throw new BadRequestException('Limite de 40 participantes');
      return next;
    });
  }

  /** O mestre rola os que faltam; o jogador, só a própria iniciativa. */
  roll(m: Membership, entryId?: string) {
    return this.change(m, async (state) => {
      const combat = this.require(state);
      const known = await this.characters(m.campaignId, combat.entries.map((e) => e.characterId));
      const waiting = combat.entries.filter((e) => e.total === null && known.has(e.characterId) && (!entryId || e.id === entryId));
      if (m.role !== 'MASTER') {
        const c = waiting[0] && known.get(waiting[0].characterId);
        if (!entryId || !c || c.kind !== 'PC' || c.ownerId !== m.userId) {
          throw new ForbiddenException('Você só pode rolar a sua própria iniciativa, uma vez');
        }
      }
      const roll = (e: Entry) => {
        const pool = initiativeOf(known.get(e.characterId)!, e);
        return rollTest(pool.attribute, pool.mod, pool.bonus, rng).total;
      };
      for (const e of waiting.filter((x) => !x.enemy)) Object.assign(e, { total: roll(e), tie: 0 });
      // Um único teste para todos os inimigos, com o menor bônus (p. 83).
      const enemies = waiting.filter((x) => x.enemy);
      if (enemies.length) {
        const bonus = (e: Entry) => initiativeOf(known.get(e.characterId)!, e).bonus;
        const total = roll(enemies.reduce((low, e) => (bonus(e) < bonus(low) ? e : low)));
        for (const e of enemies) Object.assign(e, { total, tie: 0 });
      }
      // Desempate só quando todos já rolaram.
      if (combat.entries.every((e) => e.total !== null || !known.has(e.characterId))) breakTies(combat.entries);
      return combat;
    });
  }

  edit(m: Membership, entryId: string, input: z.output<typeof combatEntrySchema>) {
    return this.change(m, (state) => {
      const combat = this.require(state);
      const entry = combat.entries.find((e) => e.id === entryId);
      if (!entry) throw new NotFoundException('Participante não encontrado');
      Object.assign(entry, input, input.total !== undefined ? { tie: 0 } : {});
      if (input.total !== undefined) breakTies(combat.entries);
      return combat;
    });
  }

  remove(m: Membership, entryId: string) {
    return this.change(m, (state) => {
      const combat = this.require(state);
      if (combat.turn === entryId) {
        const list = ordered(combat.entries);
        const i = list.findIndex((e) => e.id === entryId);
        combat.turn = list[i + 1]?.id ?? null;
      }
      combat.entries = combat.entries.filter((e) => e.id !== entryId);
      return combat.entries.length ? combat : null;
    });
  }

  /** O mestre avança sempre; o jogador, só para encerrar o próprio turno. */
  next(m: Membership) {
    return this.change(m, async (state) => {
      const combat = this.require(state);
      const known = await this.characters(m.campaignId, combat.entries.map((e) => e.characterId));
      const list = ordered(combat.entries).filter((e) => e.total !== null && known.has(e.characterId));
      if (!list.length) throw new BadRequestException('Role a iniciativa antes');
      const at = list.findIndex((e) => e.id === combat.turn);
      if (m.role !== 'MASTER') {
        const c = at >= 0 ? known.get(list[at]!.characterId) : undefined;
        if (!c || c.kind !== 'PC' || c.ownerId !== m.userId) throw new ForbiddenException('Não é o seu turno');
      }
      let i = at;
      for (let step = 0; step <= list.length * 2; step++) {
        i += 1;
        if (i >= list.length) {
          i = 0;
          if (at >= 0 || step > 0) combat.round += 1;
        }
        // Surpreendidos só agem a partir da segunda rodada.
        if (!(combat.round === 1 && list[i]!.surprised)) break;
      }
      combat.turn = list[i]!.id;
      return combat;
    });
  }

  end(m: Membership) {
    return this.change(m, () => null);
  }
}
