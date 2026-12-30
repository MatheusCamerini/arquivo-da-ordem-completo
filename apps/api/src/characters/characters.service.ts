import { MAX_TOKEN_IMAGES, readTokenStyle, type TokenStyle } from '@ordem/shared';
import sharp from 'sharp';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { compute, worsened, type Derived } from '@ordem/rules';
import {
  emptySheet, type CharacterDto, type CharacterKind, type CharacterSummaryDto, type SheetData,
  type createCharacterSchema, type importCharacterSchema, type updateCharacterSchema, type transferSchema, vitalsSchema,
} from '@ordem/shared';
import type { z } from 'zod';
import type { Membership } from '../campaigns/campaign.guard.js';
import { PrismaService } from '../common/prisma.service.js';
import { Prisma, type Character } from '../generated/client.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { sees, shared } from '../common/audience.js';
import { portraitOf, portraitSelect } from './portrait.js';

const MAX_PER_PLAYER = 10;
const STATS = ['pv', 'pe', 'san'] as const;

const sheetOf = (c: Character): SheetData => ({ ...emptySheet(), ...(c.data as unknown as Partial<SheetData>) });

/**
 * Ficha restrita: recusa o que as regras não permitem. Só barra o que a
 * alteração cria ou piora, para nunca travar uma ficha que já estava assim.
 */
function enforceRules(before: SheetData, after: SheetData, isMaster: boolean, finishing: boolean) {
  if (after.build.free) return;
  if (!isMaster) {
    const bonus = (s: SheetData) => Object.entries(s.build.skills).filter(([, v]) => v.bonus).map(([k, v]) => `${k}:${v.bonus}`).sort().join();
    const adjust = (s: SheetData) => Object.values({ ...emptySheet().build.adjust, ...s.build.adjust }).join();
    if (bonus(before) !== bonus(after) || adjust(before) !== adjust(after)) {
      throw new ForbiddenException('Na ficha restrita, só o mestre dá bônus e ajustes manuais');
    }
  }
  const derived = compute(after.build, after.gear.inventory);
  const broken = worsened(compute(before.build, before.gear.inventory).violations, derived.violations);
  if (broken.length) throw new BadRequestException(`As regras não permitem: ${broken.map((v) => v.message).join(' ')}`);
  if (finishing && !isMaster) {
    const missing = [...derived.violations.map((v) => v.message), ...derived.pending];
    if (missing.length) throw new BadRequestException(`Ainda não dá para concluir: ${missing.join(' ')}`);
  }
}

/** Máximos sempre calculados no servidor; ameaças usam a ficha simplificada. */
function maxima(kind: CharacterKind, sheet: SheetData) {
  if (kind === 'THREAT') return { derived: null, pv: sheet.statblock.pvMax, pe: 0, san: 0 };
  const derived: Derived = compute(sheet.build, sheet.gear.inventory);
  return { derived, pv: derived.pvMax, pe: derived.peMax, san: derived.sanMax };
}

@Injectable()
export class CharactersService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
  ) {}

  private hasFullAccess(c: Character, m: Membership) {
    return m.role === 'MASTER' || (c.kind === 'PC' && c.ownerId === m.userId);
  }

  /** Quem não pode ver recebe 404, como se a ficha não existisse. */
  private assertVisible<T extends Character>(c: T | null | undefined, m: Membership): T {
    if (!c || c.campaignId !== m.campaignId || !(this.hasFullAccess(c, m) || sees(c, m.userId))) {
      throw new NotFoundException('Ficha não encontrada');
    }
    return c;
  }

  /** Resposta montada campo a campo conforme o acesso. */
  private summary(c: Character & { image?: { url: string | null; updatedAt: Date } | null }, m: Membership): CharacterSummaryDto {
    const base = { id: c.id, name: c.name, kind: c.kind, portrait: portraitOf(c) };
    if (!this.hasFullAccess(c, m)) return { ...base, access: 'public', publicInfo: c.publicInfo };
    const max = maxima(c.kind, sheetOf(c));
    return {
      ...base,
      access: 'full',
      ownerId: c.ownerId,
      conditions: c.conditions as string[],
      ...(m.role === 'MASTER' ? { revealed: c.revealed, sharedWith: c.sharedWith, publicInfo: c.publicInfo, folder: c.folder } : {}),
      vitals: {
        pv: { current: c.pv, max: max.pv, temp: c.pvTemp },
        pe: { current: c.pe, max: max.pe, temp: c.peTemp },
        san: { current: c.san, max: max.san, temp: c.sanTemp },
      },
    };
  }

  private async permissions(c: Character, m: Membership) {
    if (m.role === 'MASTER') return { profile: true, build: true, gear: true, vitals: true, delete: true, manage: true };
    const campaign = await this.db.campaign.findUniqueOrThrow({ where: { id: m.campaignId }, select: { settings: true } });
    const settings = campaign.settings as { playersEditVitals?: boolean; playersEditBuild?: boolean };
    return {
      profile: true,
      gear: true,
      build: c.inCreation || settings.playersEditBuild === true,
      vitals: settings.playersEditVitals !== false,
      delete: c.inCreation,
      manage: false,
    };
  }

  async list(m: Membership) {
    const rows = await this.db.character.findMany({
      where: {
        campaignId: m.campaignId,
        ...(m.role === 'MASTER' ? {} : { OR: [{ ownerId: m.userId, kind: 'PC' }, { revealed: true }, { sharedWith: { has: m.userId } }] }),
      },
      orderBy: { createdAt: 'asc' },
      include: { image: portraitSelect },
    });
    return rows.map((c) => this.summary(c, m));
  }

  async get(m: Membership, id: string): Promise<CharacterDto> {
    const c = this.assertVisible(
      await this.db.character.findUnique({ where: { id }, include: { image: portraitSelect } }), m);
    const summary = this.summary(c, m);
    if (summary.access === 'public') return summary;
    const sheet = sheetOf(c);
    return {
      ...summary,
      version: c.version,
      inCreation: c.inCreation,
      sheet,
      derived: maxima(c.kind, sheet).derived,
      can: await this.permissions(c, m),
    };
  }

  private async assertPlayer(campaignId: string, userId: string) {
    const member = await this.db.campaignMember.findUnique({
      where: { campaignId_userId: { campaignId, userId } },
    });
    if (member?.role !== 'PLAYER') throw new BadRequestException('O dono precisa ser um jogador desta campanha');
  }

  async create(m: Membership, input: z.output<typeof createCharacterSchema>) {
    const isMaster = m.role === 'MASTER';
    if (!isMaster && input.kind !== 'PC') throw new ForbiddenException('Apenas o mestre cria NPCs e ameaças');
    const ownerId = !isMaster ? m.userId : input.kind === 'PC' ? (input.ownerId ?? null) : null;
    if (isMaster && ownerId) await this.assertPlayer(m.campaignId, ownerId);
    if (!isMaster) {
      const owned = await this.db.character.count({ where: { campaignId: m.campaignId, ownerId: m.userId } });
      if (owned >= MAX_PER_PLAYER) throw new BadRequestException('Limite de fichas atingido nesta campanha');
    }
    const sheet = emptySheet();
    const max = maxima(input.kind, sheet);
    const c = await this.db.character.create({
      data: {
        campaignId: m.campaignId,
        kind: input.kind,
        name: input.name,
        ownerId,
        inCreation: input.kind === 'PC' && ownerId !== null,
        data: sheet as unknown as Prisma.InputJsonValue,
        pv: max.pv, pe: max.pe, san: max.san,
      },
    });
    this.realtime.characterChanged(m.campaignId, c.id, c.ownerId, false);
    return { id: c.id };
  }

  /**
   * Cria uma ficha nova a partir de um arquivo exportado. Do jogador, o arquivo
   * vale como qualquer edição dele: modo restrito, sem prestígio nem bônus.
   */
  async import(m: Membership, file: z.output<typeof importCharacterSchema>) {
    const isMaster = m.role === 'MASTER';
    if (!isMaster && file.kind !== 'PC') throw new ForbiddenException('Apenas o mestre importa NPCs e ameaças');
    const ownerId = isMaster ? null : m.userId;
    const sheet: SheetData = JSON.parse(JSON.stringify(file.sheet));
    if (!isMaster) {
      const owned = await this.db.character.count({ where: { campaignId: m.campaignId, ownerId: m.userId } });
      if (owned >= MAX_PER_PLAYER) throw new BadRequestException('Limite de fichas atingido nesta campanha');
      const empty = emptySheet();
      sheet.build.free = false;
      sheet.build.prestige = 0;
      sheet.build.adjust = empty.build.adjust;
      for (const skill of Object.values(sheet.build.skills)) skill.bonus = 0;
      sheet.statblock = empty.statblock;
      // O arquivo do jogador não pode dar acesso a documentos.
      for (const item of sheet.gear.inventory) delete item.docId;
      enforceRules(empty, sheet, false, false);
    }
    const max = maxima(file.kind, sheet);
    // Só o mestre restaura PV, PE e SAN do arquivo, sempre dentro do máximo.
    const vitals = Object.fromEntries(STATS.flatMap((stat) => {
      const saved = isMaster ? file.vitals?.[stat] : undefined;
      return [[stat, saved ? Math.min(saved.current, max[stat]) : max[stat]], [`${stat}Temp`, saved?.temp ?? 0]];
    })) as Record<'pv' | 'pe' | 'san' | 'pvTemp' | 'peTemp' | 'sanTemp', number>;
    const c = await this.db.character.create({
      data: {
        campaignId: m.campaignId, kind: file.kind, name: file.name, ownerId,
        inCreation: !isMaster,
        data: sheet as unknown as Prisma.InputJsonValue,
        ...vitals,
      },
    });
    this.realtime.characterChanged(m.campaignId, c.id, c.ownerId, false);
    return { id: c.id };
  }

  async image(m: Membership, id: string) {
    this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    const row = await this.db.characterImage.findUnique({ where: { characterId: id }, select: { data: true } });
    if (!row?.data) throw new NotFoundException('Esta ficha não tem imagem');
    return Buffer.from(row.data);
  }

  /** Retrato: o mestre em qualquer ficha; o jogador só na própria. */
  async assertCanSetImage(m: Membership, id: string) {
    const c = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (!this.hasFullAccess(c, m)) throw new ForbiddenException('Você não pode editar esta ficha');
    return c;
  }

  private async saveImage(m: Membership, id: string, image: { data: Uint8Array<ArrayBuffer> | null; url: string | null }) {
    const c = await this.assertCanSetImage(m, id);
    await this.db.characterImage.upsert({
      where: { characterId: id },
      create: { characterId: id, ...image },
      update: image,
    });
    this.realtime.characterChanged(m.campaignId, id, c.ownerId, shared(c));
  }

  async upload(m: Membership, id: string, file: Buffer) {
    // Sempre decodifica e regrava: metadados e o arquivo original são descartados.
    let data: Buffer;
    try {
      const input = sharp(file, { limitInputPixels: 40_000_000 });
      const { format } = await input.metadata();
      if (!format || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('formato');
      data = await input.rotate().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 }).toBuffer();
    } catch {
      throw new BadRequestException('Envie uma imagem JPG, PNG ou WebP válida');
    }
    await this.saveImage(m, id, { data: new Uint8Array(data), url: null });
  }

  link(m: Membership, id: string, url: string) {
    return this.saveImage(m, id, { data: null, url });
  }

  async removeImage(m: Membership, id: string) {
    const c = await this.assertCanSetImage(m, id);
    await this.db.characterImage.deleteMany({ where: { characterId: id } });
    this.realtime.characterChanged(m.campaignId, id, c.ownerId, shared(c));
  }

  /** Trava a linha para que duas alterações simultâneas não se sobrescrevam. */
  private async lock(tx: Prisma.TransactionClient, m: Membership, id: string) {
    await tx.$queryRaw`SELECT 1 FROM "Character" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return this.assertVisible(await tx.character.findUnique({ where: { id } }), m);
  }

  async update(m: Membership, id: string, input: z.output<typeof updateCharacterSchema>) {
    const current = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (!this.hasFullAccess(current, m)) throw new ForbiddenException('Você não pode editar esta ficha');
    const can = await this.permissions(current, m);
    const { version, name, profile, build, gear, notes, statblock, inCreation, revealed, sharedWith, publicInfo, ownerId } = input;
    if (!can.manage) {
      // Jogador pode encerrar a própria criação, nunca reabri-la.
      if (revealed !== undefined || sharedWith !== undefined || publicInfo !== undefined || ownerId !== undefined || statblock || inCreation === true) {
        throw new ForbiddenException('Apenas o mestre pode fazer isso');
      }
      if (build && !can.build) throw new ForbiddenException('O mestre bloqueou a alteração destes dados');
      if (build && build.prestige !== (sheetOf(current).build.prestige ?? 0)) {
        throw new ForbiddenException('Só o mestre altera os pontos de prestígio');
      }
      if (build && build.free !== (sheetOf(current).build.free ?? false)) {
        throw new ForbiddenException('Só o mestre muda o modo da ficha');
      }
    }
    if (ownerId && current.kind !== 'PC') throw new BadRequestException('Só personagens de jogador têm dono');
    if (ownerId) await this.assertPlayer(m.campaignId, ownerId);
    for (const userId of sharedWith ?? []) await this.assertPlayer(m.campaignId, userId);

    const after = await this.db.$transaction(async (tx) => {
      const c = await this.lock(tx, m, id);
      if (c.version !== version) throw new ConflictException('A ficha mudou. Recarregue antes de salvar.');
      const before = sheetOf(c);
      const sheet: SheetData = {
        profile: profile ?? before.profile,
        build: build ?? before.build,
        gear: gear ?? before.gear,
        notes: notes ?? before.notes,
        statblock: statblock ?? before.statblock,
      };
      const finishing = c.inCreation && inCreation === false;
      // Jogador move e reorganiza itens, mas não escolhe que documento eles abrem.
      if (!can.manage && gear) {
        const had = new Set(before.gear.inventory.map((i) => i.docId));
        if (gear.inventory.some((i) => i.docId && !had.has(i.docId))) throw new ForbiddenException('Só o mestre anexa documentos');
      }
      if (c.kind !== 'THREAT' && (build || gear || finishing)) enforceRules(before, sheet, can.manage, finishing);
      const oldMax = maxima(c.kind, before);
      const newMax = maxima(c.kind, sheet);
      // Quem estava com o valor cheio continua cheio; os demais só são limitados ao novo máximo.
      const vitals = Object.fromEntries(
        STATS.map((s) => [s, c[s] >= oldMax[s] ? newMax[s] : Math.min(c[s], newMax[s])]),
      );
      return tx.character.update({
        where: { id },
        data: {
          name, inCreation, revealed, sharedWith, publicInfo, ownerId,
          data: sheet as unknown as Prisma.InputJsonValue,
          version: { increment: 1 },
          ...vitals,
        },
      });
    });
    this.realtime.characterChanged(m.campaignId, id, after.ownerId, shared(current) || shared(after));
    if (current.ownerId && current.ownerId !== after.ownerId) {
      this.realtime.characterChanged(m.campaignId, id, current.ownerId, false);
    }
    return this.get(m, id);
  }

  async vitals(m: Membership, id: string, input: z.output<typeof vitalsSchema>) {
    const current = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (!this.hasFullAccess(current, m)) throw new ForbiddenException('Você não pode editar esta ficha');
    if (!(await this.permissions(current, m)).vitals) {
      throw new ForbiddenException('O mestre bloqueou a alteração de PV, PE e SAN');
    }
    const after = await this.db.$transaction(async (tx) => {
      const c = await this.lock(tx, m, id);
      const { stat, delta, temp } = input;
      const tempKey = `${stat}Temp` as const;
      let value = c[stat];
      let temporary = temp ?? c[tempKey];
      if (delta !== undefined) {
        const max = maxima(c.kind, sheetOf(c))[stat];
        // Pontos temporários são gastos primeiro.
        const absorbed = delta < 0 ? Math.min(temporary, -delta) : 0;
        temporary -= absorbed;
        value = Math.max(0, Math.min(max, value + delta + absorbed));
      }
      return tx.character.update({ where: { id }, data: { [stat]: value, [tempKey]: temporary } });
    });
    this.realtime.characterChanged(m.campaignId, id, after.ownerId, false);
    return this.summary(after, m).vitals;
  }

  async conditions(m: Membership, id: string, list: string[]) {
    const current = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (!this.hasFullAccess(current, m) || !(await this.permissions(current, m)).vitals) {
      throw new ForbiddenException('Você não pode mudar as condições desta ficha');
    }
    await this.db.character.update({ where: { id }, data: { conditions: [...new Set(list)] } });
    this.realtime.characterChanged(m.campaignId, id, current.ownerId, shared(current));
    // Token e iniciativa mostram as condições.
    this.realtime.combatChanged(m.campaignId);
    const maps = await this.db.mapToken.findMany({ where: { characterId: id }, select: { mapId: true, hidden: true, map: { select: { visible: true } } } });
    for (const t of maps) this.realtime.mapChanged(m.campaignId, t.mapId, t.map.visible && !t.hidden);
  }

  /** Aparência do token: o mestre muda qualquer uma; o jogador, só a do próprio personagem. */
  async tokenStyle(m: Membership, id: string, style: TokenStyle) {
    await this.assertCanStyle(m, id);
    if (style.figure && !(await this.db.characterTokenImage.count({ where: { id: style.figure, characterId: id } }))) {
      throw new BadRequestException('Essa figura não é desta ficha');
    }
    await this.db.character.update({ where: { id }, data: { tokenStyle: style } });
    await this.tokensChanged(m.campaignId, id);
  }

  /** Mesma regra da aparência: o mestre em qualquer ficha; o jogador só no próprio personagem. */
  async assertCanStyle(m: Membership, id: string) {
    const c = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (m.role !== 'MASTER' && !(c.kind === 'PC' && c.ownerId === m.userId)) {
      throw new ForbiddenException('Você só pode mudar o token do seu personagem');
    }
    return c;
  }

  private async tokensChanged(campaignId: string, characterId: string) {
    const maps = await this.db.mapToken.findMany({ where: { characterId }, select: { mapId: true, hidden: true, map: { select: { visible: true } } } });
    for (const t of maps) this.realtime.mapChanged(campaignId, t.mapId, t.map.visible && !t.hidden);
  }

  /** PNG ou WebP, mantendo a transparência; as sobras transparentes são aparadas. */
  async tokenImage(m: Membership, id: string, name: string, file: Buffer) {
    const c = await this.assertCanStyle(m, id);
    if ((await this.db.characterTokenImage.count({ where: { characterId: id } })) >= MAX_TOKEN_IMAGES) {
      throw new BadRequestException(`Limite de ${MAX_TOKEN_IMAGES} figuras por ficha. Apague uma para enviar outra.`);
    }
    let data: Buffer;
    try {
      const input = sharp(file, { limitInputPixels: 40_000_000 });
      const { format, hasAlpha } = await input.metadata();
      if (!format || !['png', 'webp'].includes(format)) throw new Error('formato');
      let image = await input.rotate().toBuffer();
      if (hasAlpha) image = await sharp(image).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).toBuffer().catch(() => image);
      data = await sharp(image).resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    } catch {
      throw new BadRequestException('Envie uma imagem PNG ou WebP válida');
    }
    const bytes = new Uint8Array(data);
    const row = await this.db.characterTokenImage.create({ data: { characterId: id, name, data: bytes }, select: { id: true } });
    const style = { ...readTokenStyle(c.tokenStyle), art: 'figura' as const, figure: row.id };
    await this.db.character.update({ where: { id }, data: { tokenStyle: style } });
    await this.tokensChanged(m.campaignId, id);
  }

  async removeTokenImage(m: Membership, id: string, imageId: string) {
    const c = await this.assertCanStyle(m, id);
    const { count } = await this.db.characterTokenImage.deleteMany({ where: { id: imageId, characterId: id } });
    if (!count) throw new NotFoundException('Figura não encontrada');
    const style = readTokenStyle(c.tokenStyle);
    if (style.figure === imageId) {
      // A que estava em uso saiu: volta à moldura, sem mostrar outra versão sem querer.
      const art = style.art === 'figura' ? ('retrato' as const) : style.art;
      await this.db.character.update({ where: { id }, data: { tokenStyle: { ...style, art, figure: null } } });
    }
    await this.tokensChanged(m.campaignId, id);
  }

  /** Para quem dá para passar itens: só nome, sem abrir a ficha de ninguém. */
  async transferTargets(m: Membership) {
    const rows = await this.db.character.findMany({
      where: this.receivers(m), select: { id: true, name: true, kind: true }, orderBy: { name: 'asc' },
    });
    return rows.map(({ id, name, kind }) => ({ id, name, npc: kind === 'NPC' }));
  }

  /**
   * Personagens de quem joga (com dono) e fichas já reveladas. NPC não revelado
   * não aparece para ninguém; jogador nunca passa item para NPC.
   */
  private receivers(m: Membership): Prisma.CharacterWhereInput {
    const played = { kind: 'PC' as const, ownerId: { not: null } };
    const shown = m.role === 'MASTER'
      ? { kind: { in: ['PC' as const, 'NPC' as const] }, OR: [{ revealed: true }, { sharedWith: { isEmpty: false } }] }
      : { kind: 'PC' as const, OR: [{ revealed: true }, { sharedWith: { has: m.userId } }] };
    return { campaignId: m.campaignId, OR: [played, shown] };
  }

  async setFolder(m: Membership, ids: string[], folder: string) {
    await this.db.character.updateMany({ where: { id: { in: ids }, campaignId: m.campaignId }, data: { folder } });
    this.realtime.characterChanged(m.campaignId, ids[0]!, null, false);
  }

  async transfer(m: Membership, id: string, input: z.output<typeof transferSchema>) {
    if (id === input.toId) throw new BadRequestException('Escolha outra ficha');
    const result = await this.db.$transaction(async (tx) => {
      // Sempre na mesma ordem, para duas trocas simultâneas não travarem uma à outra.
      for (const row of [id, input.toId].sort()) await tx.$queryRaw`SELECT 1 FROM "Character" WHERE "id" = ${row}::uuid FOR UPDATE`;
      const from = this.assertVisible(await tx.character.findUnique({ where: { id } }), m);
      if (from.kind === 'THREAT' || !this.hasFullAccess(from, m) || !(await this.permissions(from, m)).gear) {
        throw new ForbiddenException('Você não pode mexer no inventário desta ficha');
      }
      const to = await tx.character.findFirst({ where: { AND: [{ id: input.toId }, this.receivers(m)] } });
      if (!to) throw new BadRequestException('Destino inválido');

      const source = sheetOf(from);
      const target = sheetOf(to);
      const item = source.gear.inventory[input.index];
      if (!item || item.name !== input.name || item.quantity < input.quantity) {
        throw new ConflictException('O inventário mudou. Recarregue e tente de novo.');
      }
      const left = item.quantity - input.quantity;
      const give = { ...item, quantity: input.quantity, equipped: false, favorite: false };
      const mine = source.gear.inventory.flatMap((x, i) => (i !== input.index ? [x] : left ? [{ ...x, quantity: left }] : []));
      const theirs = [...target.gear.inventory];
      const same = theirs.findIndex((x) => !x.equipped && x.name === give.name && (x.catalogId ?? null) === (give.catalogId ?? null)
        && x.notes === give.notes && x.docId === give.docId && x.rank === give.rank && (x.mods ?? []).join() === (give.mods ?? []).join());
      if (same >= 0) theirs[same] = { ...theirs[same]!, quantity: Math.min(9999, theirs[same]!.quantity + give.quantity) };
      else if (theirs.length >= 100) throw new BadRequestException('O inventário de destino está cheio');
      else theirs.push(give);

      for (const [row, sheet, inventory] of [[from, source, mine], [to, target, theirs]] as const) {
        const data = { ...sheet, gear: { ...sheet.gear, inventory } };
        await tx.character.update({
          where: { id: row.id }, data: { data: data as unknown as Prisma.InputJsonValue, version: { increment: 1 } },
        });
      }
      return { from, to };
    });
    for (const c of [result.from, result.to]) this.realtime.characterChanged(m.campaignId, c.id, c.ownerId, shared(c));
  }

  async remove(m: Membership, id: string) {
    const c = this.assertVisible(await this.db.character.findUnique({ where: { id } }), m);
    if (!this.hasFullAccess(c, m) || !(await this.permissions(c, m)).delete) {
      throw new ForbiddenException('Apenas o mestre pode excluir esta ficha');
    }
    const onMaps = await this.db.mapToken.count({ where: { characterId: id, hidden: false } });
    await this.db.character.delete({ where: { id } });
    // Se havia token à vista, os jogadores também precisam atualizar o mapa.
    this.realtime.characterChanged(m.campaignId, id, c.ownerId, shared(c) || onMaps > 0);
  }
}
