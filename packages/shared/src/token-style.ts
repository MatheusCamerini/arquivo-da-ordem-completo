import { z } from 'zod';

/** A aparência do token é da ficha: vale em todos os mapas. */
export const tokenColors = ['auto', 'turquesa', 'azul', 'roxo', 'rosa', 'vermelho', 'laranja', 'dourado', 'verde', 'branco', 'preto'] as const;
/** "auto": corda para personagem de jogador, ferro para NPC e ameaça. */
export const tokenFrames = ['auto', 'corda', 'ferro', 'selo', 'sangue', 'morte', 'conhecimento', 'energia', 'medo'] as const;
export const tokenSizes = ['pequeno', 'medio', 'grande', 'enorme'] as const;
/** "retrato" usa a imagem da ficha (ou a inicial); o resto troca por um símbolo. */
export const tokenArts = ['retrato', 'inicial', 'caveira', 'olho', 'espada', 'chama', 'estrela', 'cruz', 'ancora'] as const;
export const tokenFocus = ['centro', 'topo'] as const;

export const tokenStyleSchema = z.strictObject({
  color: z.enum(tokenColors).default('auto'),
  frame: z.enum(tokenFrames).default('auto'),
  size: z.enum(tokenSizes).default('medio'),
  art: z.enum(tokenArts).default('retrato'),
  focus: z.enum(tokenFocus).default('centro'),
  /** Faixa com o nome embaixo do token. */
  label: z.boolean().default(true),
});
export type TokenStyle = z.output<typeof tokenStyleSchema>;

/** O que veio do banco ou de um backup: se não servir, vale o padrão. */
export function readTokenStyle(value: unknown): TokenStyle {
  // Campos antigos que não existem mais são ignorados, sem perder o resto.
  const read = z.object(tokenStyleSchema.shape).safeParse(value);
  return read.success ? read.data : tokenStyleSchema.parse({});
}
