import { sees } from '../common/audience.js';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ATTRIBUTES, compute, parseAttackTest, parseCritical, parseDamage, parseDice, rollTerms, rollTest, SKILLS, type DiceTerm, type RolledTerm } from '@ordem/rules';
import { emptySheet, type RollDie, type RollDto, type rollSchema, type SheetData } from '@ordem/shared';
import { randomInt } from 'node:crypto';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { PrismaService } from '../common/prisma.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import { Prisma, type Character, type DiceRoll } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

const KEEP = 200;
const SHOW = 40;
const rng = (faces: number) => randomInt(1, faces + 1);
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

type Input = z.output<typeof rollSchema>;
interface Result { label: string; total: number; dice: RollDie[]; detail: string; mark: RollDto['mark'] }

function test(label: string, attribute: number, mod: number, bonus: number, threat?: number): Result {
  const r = rollTest(attribute, mod, bonus, rng);
  const chosen = r.values.indexOf(r.kept);
  const mark = threat !== undefined && r.kept >= threat ? 'critico' : r.kept === 20 ? 'natural20' : null;
  return {
    label,
    total: r.total,
    dice: r.values.map((value, i) => ({ faces: 20, value, kept: i === chosen })),
    detail: `${r.values.length}d20, ${r.takeWorst ? 'vale o pior' : 'vale o melhor'}${bonus ? `, ${signed(bonus)}` : ''}`,
    mark,
  };
}

const written = (terms: DiceTerm[]) =>
  terms.map((t, i) => `${t.sign < 0 ? '−' : i ? '+' : ''}${t.faces ? `${t.count}d${t.faces}` : t.flat}`).join('');
const diceOf = (terms: RolledTerm[]): RollDie[] =>
  terms.flatMap((t) => t.values.map((value) => ({ faces: t.faces, value, kept: true })));
const read = (text: string) => {
  const terms = parseDice(text);
  if (!terms) throw new BadRequestException('Não entendi os dados. Use algo como 2d6+3.');
  return terms;
};

function resolve(c: Character, m: Membership, input: Input): Result {
  if (input.kind === 'custom') {
    const terms = read(input.expression);
    if (input.bonus) terms.push({ sign: input.bonus < 0 ? -1 : 1, count: 0, faces: 0, flat: Math.abs(input.bonus) });
    const first = rollTerms(terms, rng);
    const label = input.label || written(terms);
    if (input.mode === 'normal') {
      return { label, total: first.total, dice: diceOf(first.terms), detail: written(terms), mark: null };
    }
    const second = rollTerms(terms, rng);
    const high = input.mode === 'vantagem';
    const keepFirst = high ? first.total >= second.total : first.total <= second.total;
    const dice = [first, second].flatMap((r, i) => diceOf(r.terms).map((d) => ({ ...d, kept: (i === 0) === keepFirst })));
    return {
      label, total: (keepFirst ? first : second).total, dice, mark: null,
      detail: `${written(terms)} com ${input.mode}: ${first.total} e ${second.total}, vale o ${high ? 'maior' : 'menor'}`,
    };
  }
  const sheet: SheetData = { ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) };
  if (input.kind === 'manual-attack' || input.kind === 'manual-damage') return manual(sheet, input);
  if (c.kind === 'THREAT') throw new BadRequestException('Ameaças usam a rolagem livre.');
  const derived = compute(sheet.build, sheet.gear.inventory);

  if (input.kind === 'attribute') {
    const armor = input.key === 'for' || input.key === 'agi' ? derived.armorPenalty : 0;
    return test(ATTRIBUTES[input.key], sheet.build.attributes[input.key], input.dice + armor, input.bonus);
  }
  if (input.kind === 'skill') {
    const skill = SKILLS.find((s) => s.key === input.key);
    const result = derived.skills.find((s) => s.key === input.key);
    if (!skill || !result) throw new BadRequestException('Perícia desconhecida.');
    if (!result.usable && !sheet.build.free && m.role !== 'MASTER') {
      throw new BadRequestException(`${skill.name} só pode ser usada com treinamento.`);
    }
    return test(skill.name, sheet.build.attributes[skill.attribute], input.dice + result.penalty, result.bonus + input.bonus);
  }

  const attack = derived.attacks[input.index];
  if (!attack) throw new BadRequestException('Ataque não encontrado. Salve a ficha e tente de novo.');
  if (input.kind === 'attack') {
    // `dice` do ataque já vem ajustado para atributo 0.
    const attribute = attack.takeWorst ? 0 : attack.dice;
    return test(`Ataque: ${attack.name}`, attribute, input.dice + attack.penalty, attack.bonus + input.bonus, attack.threat);
  }

  const weapon = attack.damageDice[input.option] ?? attack.damageDice[0]!;
  // No crítico só os dados da arma multiplicam; bônus e dados extras não (cap. 4).
  const count = weapon.count * (input.critical ? attack.multiplier : 1);
  const main: DiceTerm[] = [{ sign: 1, count, faces: weapon.faces, flat: 0 }];
  return damage(attack.name, main, weapon.flat + input.bonus, input, attack.type, attack.explodes);
}

function damage(
  name: string, main: DiceTerm[], flat: number, input: { extra: string; critical: boolean }, type: string, explodes = false,
): Result {
  const extras = input.extra ? read(input.extra) : [];
  if (flat) extras.push({ sign: flat < 0 ? -1 : 1, count: 0, faces: 0, flat: Math.abs(flat) });
  const a = rollTerms(main, rng, explodes);
  const b = rollTerms(extras, rng);
  return {
    label: `${input.critical ? 'Dano crítico' : 'Dano'}: ${name}`,
    total: Math.max(0, a.total + b.total),
    dice: [...diceOf(a.terms), ...diceOf(b.terms)],
    detail: `${written([...main, ...extras])}${type ? ` (${type})` : ''}`,
    mark: input.critical ? 'critico' : null,
  };
}

/** Ataque escrito à mão: os dados são os que estão na ficha salva. */
function manual(sheet: SheetData, input: Extract<Input, { kind: 'manual-attack' | 'manual-damage' }>): Result {
  const attack = sheet.gear.attacks[input.index];
  if (!attack) throw new BadRequestException('Ataque não encontrado. Salve a ficha e tente de novo.');
  const name = attack.name || 'Ataque';
  const critical = parseCritical(attack.critical);
  if (input.kind === 'manual-attack') {
    const parsed = parseAttackTest(attack.test);
    if (!parsed) throw new BadRequestException('Escreva os dados de ataque como 2d20+5.');
    return test(`Ataque: ${name}`, parsed.dice, input.dice, parsed.bonus + input.bonus, critical.threat);
  }
  const parsed = parseDamage(attack.damage);
  if (!parsed) throw new BadRequestException('Escreva o dano como 1d8+2.');
  const times = input.critical ? critical.multiplier : 1;
  const main = parsed.terms.filter((t) => t.faces).map((t) => ({ ...t, count: t.count * times }));
  const flat = parsed.terms.reduce((sum, t) => sum + (t.faces ? 0 : t.sign * t.flat), 0);
  return damage(name, main, flat + input.bonus, input, parsed.type);
}

@Injectable()
export class RollsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  /**
   * O jogador recebe os detalhes só das próprias fichas. Das outras, apenas
   * nome, teste e total: os dados mostrariam os atributos do colega.
   */
  private toDto(roll: DiceRoll & { character: Character }, m: Membership, names: Map<string, string>): RollDto {
    const mine = roll.character.kind === 'PC' && roll.character.ownerId === m.userId;
    const full = m.role === 'MASTER' || mine || roll.authorId === m.userId;
    // Rolagem do mestre com ficha escondida não entrega o nome do NPC.
    const hidden = !full && roll.byMaster && !sees(roll.character, m.userId);
    const data = roll.data as unknown as Pick<Result, 'dice' | 'detail' | 'mark'>;
    const author = names.get(roll.authorId);
    return {
      id: roll.id,
      who: hidden ? 'Mestre' : `${roll.character.name}${author ? ` (${author})` : ''}`,
      label: hidden ? 'Rolagem' : roll.label,
      total: roll.total,
      secret: roll.secret,
      createdAt: roll.createdAt.toISOString(),
      mark: hidden ? null : data.mark,
      ...(full ? { dice: data.dice, detail: data.detail } : {}),
    };
  }

  private async names(ids: string[]) {
    const users = await this.db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } });
    return new Map(users.map((u) => [u.id, u.name]));
  }

  async list(m: Membership) {
    const rows = await this.db.diceRoll.findMany({
      where: {
        campaignId: m.campaignId,
        ...(m.role === 'MASTER'
          ? {}
          : { OR: [{ secret: false }, { authorId: m.userId }] }),
      },
      include: { character: true },
      orderBy: { createdAt: 'desc' },
      take: SHOW,
    });
    const names = await this.names(rows.map((r) => r.authorId));
    return rows.map((r) => this.toDto(r, m, names));
  }

  async roll(m: Membership, id: string, input: Input) {
    const c = await this.db.character.findUnique({ where: { id } });
    const owner = c?.kind === 'PC' && c.ownerId === m.userId;
    const isMaster = m.role === 'MASTER';
    // Ficha que a pessoa não vê responde 404, como nas outras rotas.
    if (!c || c.campaignId !== m.campaignId || !(isMaster || owner || sees(c, m.userId))) {
      throw new NotFoundException('Ficha não encontrada');
    }
    if (!isMaster && !owner) throw new ForbiddenException('Você só rola dados da própria ficha');
    if (c.version !== input.version) throw new ConflictException('A ficha mudou. Recarregue antes de rolar.');
    this.limiter.hit(`roll:${m.userId}`, 60, 60_000);

    const { label, total, dice, detail, mark } = resolve(c, m, input);
    const secret = input.secret ?? isMaster;
    const roll = await this.db.diceRoll.create({
      data: {
        campaignId: m.campaignId, characterId: id, authorId: m.userId, byMaster: isMaster,
        secret, label, total, data: { dice, detail, mark } as unknown as Prisma.InputJsonValue,
      },
      include: { character: true },
    });
    const old = await this.db.diceRoll.findMany({
      where: { campaignId: m.campaignId }, orderBy: { createdAt: 'desc' }, skip: KEEP, select: { id: true },
    });
    if (old.length) await this.db.diceRoll.deleteMany({ where: { id: { in: old.map((r) => r.id) } } });
    this.realtime.rollsChanged(m.campaignId, m.userId, secret);
    return this.toDto(roll, m, await this.names([m.userId]));
  }
}
