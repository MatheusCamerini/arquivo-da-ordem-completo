import { z } from 'zod';

export const conditionsSchema = z.strictObject({
  conditions: z.array(z.string().trim().min(1).max(40)).max(20),
});
export const combatantsSchema = z.strictObject({ characterIds: z.array(z.uuid()).min(1).max(40) });
export const combatRollSchema = z.strictObject({ entryId: z.uuid().optional() });
export const combatEntrySchema = z.strictObject({
  total: z.number().int().min(-99).max(199).nullable().optional(),
  surprised: z.boolean().optional(),
  hidden: z.boolean().optional(),
  /** Inimigos fazem um único teste (p. 83). */
  enemy: z.boolean().optional(),
  /** Teste de iniciativa de uma ameaça, como "2d20+5". */
  test: z.string().max(30).optional(),
});
export const transferSchema = z.strictObject({
  index: z.number().int().min(0).max(99),
  name: z.string().max(120),
  quantity: z.number().int().min(1).max(9999),
  toId: z.uuid(),
});

export interface CombatEntryDto {
  id: string; name: string; total: number | null; surprised: boolean; current: boolean;
  /** É do jogador que está vendo. */
  mine: boolean;
  portrait?: string; conditions?: string[];
  /** Só o mestre recebe. */
  characterId?: string; hidden?: boolean; enemy?: boolean; test?: string;
}
export interface CombatDto { round: number; entries: CombatEntryDto[] }
export interface RestoreDto { id: string; name: string; characters: number; maps: number; warnings: string[] }
