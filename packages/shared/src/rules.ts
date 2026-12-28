import { z } from 'zod';

/** Regra criada pelo mestre para a campanha. */
export const campaignRuleSchema = z.strictObject({
  title: z.string().trim().min(1, 'Dê um título').max(120),
  body: z.string().trim().min(1, 'Escreva a regra').max(5000),
  /** false: só o mestre vê. */
  visible: z.boolean().default(true),
});
export type CampaignRuleInput = z.input<typeof campaignRuleSchema>;
export interface CampaignRuleDto { id: string; title: string; body: string; visible: boolean }
