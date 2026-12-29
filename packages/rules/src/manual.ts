/** Leitura dos ataques escritos à mão na ficha. */
import { parseDice, type DiceTerm } from './dice.js';

/**
 * Dados de ataque: um teste com d20, como "2d20+5" (vale o melhor).
 * Aceita texto junto ("Luta 2d20+5"). "0d20" rola dois e vale o pior.
 */
export function parseAttackTest(text: string): { dice: number; bonus: number } | null {
  const found = /(\d*)d20((?:\s*[+-]\s*\d+(?![\dd]))*)(?!\s*[+-]\s*\d*d)(?!\d)/i.exec(text);
  if (!found) return null;
  const dice = found[1] ? Number(found[1]) : 1;
  const bonus = (found[2]!.match(/[+-]\s*\d+/g) ?? []).reduce((sum, n) => sum + Number(n.replace(/\s/g, '')), 0);
  return dice <= 20 && Math.abs(bonus) <= 100 ? { dice, bonus } : null;
}

/** Dano: dados no começo e, se quiser, o tipo depois ("1d8+2 corte"). */
export function parseDamage(text: string): { terms: DiceTerm[]; type: string } | null {
  const found = /^\s*((?:\d*d\d+|\d+)(?:\s*[+-]\s*(?:\d*d\d+|\d+))*)(?:\s+(.*))?$/i.exec(text);
  if (!found) return null;
  const terms = parseDice(found[1]!);
  const type = (found[2] ?? '').trim();
  // Sobrou um sinal depois dos dados: a expressão está incompleta.
  return terms && !/^[+-]/.test(type) ? { terms, type } : null;
}

/** "19", "x3", "19/x3". Vazio: ameaça 20, multiplicador x2. */
export function parseCritical(text: string): { threat: number; multiplier: number } {
  const clean = text.toLowerCase().replace(/\s/g, '');
  const times = /[x×](\d+)/.exec(clean);
  const threat = Number(/\d+/.exec(clean.replace(/[x×]\d+/g, ''))?.[0] ?? 20);
  return {
    threat: threat >= 2 && threat <= 20 ? threat : 20,
    multiplier: Math.min(10, Math.max(1, Number(times?.[1] ?? 2))),
  };
}
