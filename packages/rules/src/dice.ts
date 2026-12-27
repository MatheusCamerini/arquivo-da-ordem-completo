// Rolagens. Testes: 1d20 por ponto de atributo, vale o melhor; atributo 0 rola 2d20 e vale o pior.
// +O e −O somam ou tiram d20 (capítulos 2 e 4).

/** Sorteia um número de 1 a `faces`. No servidor usa o gerador criptográfico. */
export type Rng = (faces: number) => number;

export interface DiceTerm { sign: 1 | -1; count: number; faces: number; flat: number }
export interface RolledTerm extends DiceTerm { values: number[] }

export function testPool(attribute: number, mod = 0) {
  const n = attribute + mod;
  return n >= 1 ? { dice: Math.min(n, 20), takeWorst: false } : { dice: 2, takeWorst: true };
}

export function rollTest(attribute: number, mod: number, bonus: number, rng: Rng) {
  const pool = testPool(attribute, mod);
  const values = Array.from({ length: pool.dice }, () => rng(20));
  const kept = pool.takeWorst ? Math.min(...values) : Math.max(...values);
  return { values, kept, takeWorst: pool.takeWorst, bonus, total: kept + bonus };
}

/** Lê expressões como "2d6+1d8+3" ou "d20-2". Devolve null se não entender. */
export function parseDice(text: string): DiceTerm[] | null {
  const clean = text.replace(/\s+/g, '').toLowerCase();
  if (!clean || clean.length > 60 || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(clean)) return null;
  const terms: DiceTerm[] = [];
  let dice = 0;
  for (const [, op, body] of clean.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const sign = op === '-' ? -1 : 1;
    if (body!.includes('d')) {
      const [n, f] = body!.split('d');
      const count = n ? Number(n) : 1, faces = Number(f);
      dice += count;
      if (count < 1 || faces < 2 || faces > 100 || dice > 60) return null;
      terms.push({ sign, count, faces, flat: 0 });
    } else {
      const flat = Number(body);
      if (flat > 1000) return null;
      terms.push({ sign, count: 0, faces: 0, flat });
    }
  }
  return terms.length <= 10 ? terms : null;
}

/** `explode`: cada resultado máximo rola mais um dado (motosserra, p. 58). */
export function rollTerms(terms: DiceTerm[], rng: Rng, explode = false): { terms: RolledTerm[]; total: number } {
  const rolled = terms.map((t): RolledTerm => {
    const values: number[] = [];
    let left = t.count;
    while (left > 0 && values.length < 200) {
      const v = rng(t.faces);
      values.push(v);
      left -= 1;
      if (explode && v === t.faces) left += 1;
    }
    return { ...t, values };
  });
  const total = rolled.reduce((sum, t) => sum + t.sign * (t.faces ? t.values.reduce((a, b) => a + b, 0) : t.flat), 0);
  return { terms: rolled, total };
}
