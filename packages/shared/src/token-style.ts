import { z } from 'zod';

/** A aparência do token é da ficha: vale em todos os mapas. */
export const tokenColors = ['auto', 'turquesa', 'azul', 'roxo', 'rosa', 'vermelho', 'laranja', 'dourado', 'verde', 'branco', 'preto'] as const;
/** "auto": corda para personagem de jogador, ferro para NPC e ameaça. */
export const tokenFrames = ['auto', 'corda', 'ferro', 'selo', 'sangue', 'morte', 'conhecimento', 'energia', 'medo'] as const;
/** Tamanho em porcentagem; 100% é o padrão. */
export const MIN_TOKEN_SIZE = 30;
export const MAX_TOKEN_SIZE = 400;
/** Quem escolheu um dos tamanhos antigos, pelo nome, continua com o mesmo tamanho na tela. */
const oldSizes: Record<string, number> = { minimo: 47, mini: 69, pequeno: 100, medio: 133, grande: 193, enorme: 280, gigante: 400 };
/** "retrato" usa a imagem da ficha (ou a inicial); "figura" é um PNG solto, sem moldura; o resto são símbolos. */
export const tokenArts = ['retrato', 'inicial', 'caveira', 'olho', 'espada', 'chama', 'estrela', 'cruz', 'ancora', 'figura'] as const;
export const tokenFocus = ['centro', 'topo'] as const;

export const tokenStyleSchema = z.strictObject({
  color: z.enum(tokenColors).default('auto'),
  frame: z.enum(tokenFrames).default('auto'),
  size: z.preprocess((v) => (typeof v === 'string' ? oldSizes[v] : v), z.number().int().min(MIN_TOKEN_SIZE).max(MAX_TOKEN_SIZE)).default(100),
  art: z.enum(tokenArts).default('retrato'),
  focus: z.enum(tokenFocus).default('centro'),
  /** Faixa com o nome embaixo do token. */
  label: z.boolean().default(false),
  /** Giro em graus e espelhamento, só da imagem. */
  rotation: z.number().int().min(0).max(359).default(0),
  flip: z.boolean().default(false),
  /** Qual das figuras enviadas está em uso. */
  figure: z.uuid().nullable().default(null),
});
export const MAX_TOKEN_IMAGES = 8;
export type TokenStyle = z.output<typeof tokenStyleSchema>;

/** O que veio do banco ou de um backup: se não servir, vale o padrão. */
export function readTokenStyle(value: unknown): TokenStyle {
  // Campos antigos que não existem mais são ignorados, sem perder o resto.
  const read = z.object(tokenStyleSchema.shape).safeParse(value);
  return read.success ? read.data : tokenStyleSchema.parse({});
}
