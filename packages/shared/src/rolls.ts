import { z } from 'zod';

const common = {
  /** +O e −O dados pela situação. */
  dice: z.number().int().min(-10).max(10).default(0),
  bonus: z.number().int().min(-100).max(100).default(0),
  /** Só o mestre (e quem rolou) vê. Se omitido: secreta quando é o mestre. */
  secret: z.boolean().optional(),
  /** Versão da ficha que a tela está mostrando. */
  version: z.number().int(),
};
const index = z.number().int().min(0).max(200);

export const rollSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('attribute'), key: z.enum(['agi', 'for', 'int', 'pre', 'vig']), ...common }),
  z.object({ kind: z.literal('skill'), key: z.string().max(40), ...common }),
  z.object({ kind: z.literal('attack'), index, ...common }),
  z.object({
    kind: z.literal('damage'), index, option: z.number().int().min(0).max(3).default(0),
    critical: z.boolean().default(false),
    /** Dados que não multiplicam no crítico (ex.: Ataque Furtivo). */
    extra: z.string().trim().max(60).default(''),
    ...common,
  }),
  /** Ataques escritos à mão na ficha (`gear.attacks`). */
  z.object({ kind: z.literal('manual-attack'), index, ...common }),
  z.object({
    kind: z.literal('manual-damage'), index,
    critical: z.boolean().default(false),
    extra: z.string().trim().max(60).default(''),
    ...common,
  }),
  z.object({
    kind: z.literal('custom'), expression: z.string().trim().min(1).max(60), label: z.string().trim().max(60).default(''),
    /** Vantagem ou desvantagem: rola a expressão duas vezes e vale o maior ou o menor total. */
    mode: z.enum(['normal', 'vantagem', 'desvantagem']).default('normal'),
    ...common,
  }),
]);
export type RollInput = z.input<typeof rollSchema>;

export interface RollDie { faces: number; value: number; kept: boolean }
export interface RollDto {
  id: string;
  who: string;
  label: string;
  total: number;
  secret: boolean;
  createdAt: string;
  /** Ausentes quando a rolagem é de outra pessoa. */
  dice?: RollDie[];
  detail?: string;
  /** 'natural20' em testes; 'critico' quando atinge a margem de ameaça. */
  mark?: 'natural20' | 'critico' | null;
}
