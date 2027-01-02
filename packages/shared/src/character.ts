import { NEX_LEVELS, type Derived } from '@ordem/rules';
import { z } from 'zod';

const line = (max = 120) => z.string().trim().max(max);
const text = z.string().max(5000);
const attr = z.number().int().min(0).max(10);
const mod = z.number().int().min(-500).max(500);
/** Ajuste de PV, PE e SAN: largo o bastante para criaturas montadas como NPC. */
const pool = z.number().int().min(-9999).max(9999);
const count = z.number().int().min(0).max(9999);

export const profileSchema = z.object({
  playerName: line(60), age: line(20), rank: line(60),
  history: text, appearance: text, personality: text, traits: text,
  /** Descrição que a pessoa escreve para cada habilidade, pelo nome dela. */
  abilityNotes: z.record(line(120), z.string().max(2000)).default({}),
});
export const buildSchema = z.object({
  classId: line(60).nullable(),
  originId: line(60).nullable(),
  trailId: line(60).nullable(),
  nex: z.number().refine((n) => NEX_LEVELS.includes(n), 'NEX inválido'),
  attributes: z.object({ agi: attr, for: attr, int: attr, pre: attr, vig: attr }),
  skills: z.record(line(40), z.object({ degree: z.number().int().min(0).max(3), bonus: mod })),
  powers: z.array(line(80)).max(40),
  /** Pontos de prestígio: só o mestre altera. */
  prestige: z.number().int().min(0).max(9999).default(0),
  adjust: z.object({ pv: pool, pe: pool, san: pool, defense: mod, movement: mod }),
  /** Ficha livre (sem travas de regra): só o mestre altera. */
  free: z.boolean().default(false),
  versatile: line(60).nullable().default(null),
  affinity: z.enum(['', 'conhecimento', 'energia', 'morte', 'sangue']).default(''),
  paranormal: z.array(z.object({
    id: line(60),
    element: z.enum(['conhecimento', 'energia', 'morte', 'sangue']).optional(),
    ritual: line(80).optional(),
    power: line(80).optional(),
  })).max(30).default([]),
  rituals: z.array(line(80)).max(100).default([]),
  /** Habilidades, poderes paranormais e rituais anotados à mão. */
  abilities: z.array(z.object({
    type: z.enum(['habilidade', 'paranormal', 'ritual', 'extra']),
    name: line(), description: text,
  })).max(80),
});
export const gearSchema = z.object({
  resistances: line(300),
  protections: line(300),
  carryCapacity: count,
  attacks: z.array(z.object({
    name: line(), test: line(60), damage: line(60), critical: line(30), range: line(30),
    description: z.string().max(1000).default(''),
  })).max(30),
  inventory: z.array(z.object({
    category: z.enum(['arma', 'protecao', 'equipamento', 'geral', 'amaldicoado', 'componente']),
    name: line(), quantity: count, spaces: z.number().min(0).max(100), notes: line(500),
    catalogId: line(60).nullable().default(null),
    rank: z.number().int().min(0).max(4).default(0),
    mods: z.array(line(30)).max(8).default([]),
    equipped: z.boolean().default(false),
    favorite: z.boolean().default(false),
    discount: z.boolean().default(false),
    /** Documento anexado; o jogador lê enquanto o item estiver com ele. */
    docId: z.uuid().optional(),
  })).max(100),
});
export const notesSchema = z.array(z.object({
  type: z.enum(['anotacao', 'objetivo', 'pista', 'informacao']), text,
})).max(100);
export const statblockSchema = z.object({
  pvMax: count, defense: count, movement: line(40),
  attributes: line(200), skills: text, resistances: text, attacks: text, abilities: text, notes: text,
});

export type Profile = z.infer<typeof profileSchema>;
export type BuildData = z.infer<typeof buildSchema>;
export type Gear = z.infer<typeof gearSchema>;
export type Notes = z.infer<typeof notesSchema>;
export type Statblock = z.infer<typeof statblockSchema>;
export interface SheetData { profile: Profile; build: BuildData; gear: Gear; notes: Notes; statblock: Statblock }

export const emptySheet = (): SheetData => ({
  profile: { playerName: '', age: '', rank: '', history: '', appearance: '', personality: '', traits: '', abilityNotes: {} },
  build: {
    classId: null, originId: null, trailId: null, nex: 5,
    attributes: { agi: 1, for: 1, int: 1, pre: 1, vig: 1 },
    skills: {}, powers: [], abilities: [], prestige: 0,
    free: false, versatile: null, affinity: '', paranormal: [], rituals: [],
    adjust: { pv: 0, pe: 0, san: 0, defense: 0, movement: 0 },
  },
  gear: { resistances: '', protections: '', carryCapacity: 0, attacks: [], inventory: [] },
  notes: [],
  statblock: { pvMax: 1, defense: 10, movement: '9 m', attributes: '', skills: '', resistances: '', attacks: '', abilities: '', notes: '' },
});

export const kindSchema = z.enum(['PC', 'NPC', 'THREAT']);
export type CharacterKind = z.infer<typeof kindSchema>;

export const createCharacterSchema = z.object({
  name: line(80).min(1, 'Dê um nome ao personagem'),
  kind: kindSchema.default('PC'),
  ownerId: z.uuid().nullable().optional(),
});
export const updateCharacterSchema = z.strictObject({
  version: z.number().int(),
  name: line(80).min(1).optional(),
  profile: profileSchema.optional(),
  build: buildSchema.optional(),
  gear: gearSchema.optional(),
  notes: notesSchema.optional(),
  statblock: statblockSchema.optional(),
  inCreation: z.boolean().optional(),
  revealed: z.boolean().optional(),
  sharedWith: z.array(z.uuid()).max(20).optional(),
  publicInfo: text.optional(),
  ownerId: z.uuid().nullable().optional(),
});
export const vitalsSchema = z.strictObject({
  stat: z.enum(['pv', 'pe', 'san']),
  /** delta: dano/gasto (negativo) ou cura (positivo); temp: define os pontos temporários. */
  delta: z.number().int().min(-9999).max(9999).optional(),
  temp: count.optional(),
}).refine((v) => (v.delta === undefined) !== (v.temp === undefined), 'Informe delta ou temp');

export interface Vital { current: number; max: number; temp: number }
export interface CharacterSummaryDto {
  id: string;
  name: string;
  kind: CharacterKind;
  /** 'public': o jogador só recebe nome e informação liberada. */
  access: 'full' | 'public';
  conditions?: string[];
  /** Só o mestre. */
  folder?: string;
  ownerId?: string | null;
  revealed?: boolean;
  sharedWith?: string[];
  vitals?: { pv: Vital; pe: Vital; san: Vital };
  publicInfo?: string;
  /** Endereço do retrato; só vem para quem pode ver a ficha. */
  portrait?: string;
}
export interface CharacterDto extends CharacterSummaryDto {
  version?: number;
  inCreation?: boolean;
  sheet?: SheetData;
  derived?: Derived | null;
  can?: { profile: boolean; build: boolean; gear: boolean; vitals: boolean; delete: boolean; manage: boolean };
}

export const sheetFolderSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(200),
  /** Caminho com "/" para pastas dentro de pastas. */
  folder: z.string().max(200)
    .transform((v) => v.split('/').map((s) => s.trim()).filter(Boolean))
    .refine((parts) => parts.length <= 5 && parts.every((s) => s.length <= 40), 'Até 5 pastas, com nomes de até 40 letras')
    .transform((parts) => parts.join('/')),
});

const bar = z.object({ current: count, temp: count });
/** Arquivo gerado por "Exportar → Cópia em JSON". */
export const importCharacterSchema = z.object({
  format: z.literal('arquivo-da-ordem/ficha', 'Este não é um arquivo de ficha deste site'),
  version: z.literal(1),
  name: line(80).min(1),
  kind: kindSchema,
  vitals: z.object({ pv: bar, pe: bar, san: bar }).optional(),
  sheet: z.object({ profile: profileSchema, build: buildSchema, gear: gearSchema, notes: notesSchema, statblock: statblockSchema }),
});

export const MAX_PORTRAIT_BYTES = 5 * 1024 * 1024;
export const imageLinkSchema = z.strictObject({
  url: z.url({ protocol: /^https$/, error: 'Use um link que comece com https://' }).max(500),
});
