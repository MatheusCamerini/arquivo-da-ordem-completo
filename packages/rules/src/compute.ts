import {
  ATTRIBUTES, CLASSES, DEGREE_BONUS, NEX_LEVELS, ORIGINS, POWERS, SKILLS, TRAIL_NEX, TRAILS,
  type AttributeKey,
} from './data.js';
import { CATALOG, MODS, patentOf, RANGE_NAMES, RANK_NAMES } from './equipment.js';
import { ELEMENTS, PARANORMAL, RITUALS, type Element, type Ritual } from './rituals.js';

export interface Build {
  classId: string | null;
  originId: string | null;
  trailId: string | null;
  nex: number;
  attributes: Record<AttributeKey, number>;
  /** skillKey -> grau (0 a 3) e outros bônus */
  skills: Record<string, { degree: number; bonus: number }>;
  /** ids de poderes de classe escolhidos (podem repetir) */
  powers: string[];
  /** ajustes manuais (itens, rituais, decisões do mestre) */
  adjust: { pv: number; pe: number; san: number; defense: number; movement: number };
  /** Pontos de prestígio, definidos pelo mestre. */
  prestige?: number;
  /** Ficha livre: sem travas de regra. Só o mestre muda. */
  free?: boolean;
  /** Versatilidade (NEX 50%): primeiro poder de outra trilha da classe, no lugar de um poder. */
  versatile?: string | null;
  /** Elemento escolhido em NEX 50% (p. 110). */
  affinity?: Element | '';
  /** Poderes paranormais recebidos. */
  paranormal?: ParanormalPick[];
  /** Rituais aprendidos pela classe (e por habilidades de trilha com escolha). */
  rituals?: string[];
}
export interface ParanormalPick {
  id: string;
  /** Resistir a Elemento. */
  element?: Element;
  /** Aprender Ritual. */
  ritual?: string;
  /** Expansão de Conhecimento. */
  power?: string;
}
/** Algo que as regras não permitem. `amount` mede o excesso. */
export interface Violation { key: string; amount: number; message: string }

export interface InventoryItem {
  catalogId?: string | null;
  name: string;
  quantity: number;
  /** Usados só em itens fora do catálogo. */
  spaces: number;
  rank?: number;
  mods?: string[];
  equipped?: boolean;
  /** Arma favorita (Aniquilador) ou ferramenta de trabalho (Operário). */
  favorite?: boolean;
  /** Item escolhido em Ferramenta Favorita ou Mochila de Utilidades. */
  discount?: boolean;
}
export interface Attack {
  name: string; skill: string; dice: number; takeWorst: boolean; bonus: number;
  damage: string; critical: string; range: string; type: string; notes: string[];
  /** Dados (−O) perdidos no ataque por falta de proficiência ou pela arma. */
  penalty: number;
  threat: number; multiplier: number;
  /** Cada forma de causar dano (uma ou duas mãos). */
  damageDice: { count: number; faces: number; flat: number }[];
  /** Motosserra: cada 6 rola mais um dado. */
  explodes: boolean;
}
export interface ItemInfo { rank: number; spaces: number }

export interface SkillResult { key: string; dice: number; takeWorst: boolean; bonus: number; usable: boolean; penalty: number }
export interface Derived {
  level: number;
  pvMax: number; peMax: number; sanMax: number; peLimit: number;
  defense: number; movement: number;
  skills: SkillResult[];
  /** −O em testes de Força e Agilidade por proteção sem proficiência (p. 62). */
  armorPenalty: number;
  attacks: Attack[];
  /** Na mesma ordem do inventário. */
  items: ItemInfo[];
  load: { used: number; capacity: number; max: number; overloaded: boolean };
  patent: { name: string; credit: string; limits: number[]; used: number[] };
  resistance: number;
  /** DT para resistir a habilidades, por atributo-base (p. 78). */
  abilityDc: Record<AttributeKey, number>;
  /** Habilidades recebidas automaticamente por origem, classe e trilha. */
  features: { source: string; name: string; page: number }[];
  /** Tudo que foge das regras: proibido + pendente + penalidades. */
  warnings: string[];
  violations: Violation[];
  /** Escolhas obrigatórias que ainda faltam. */
  pending: string[];
  rituals: {
    known: { ritual: Ritual; source: string }[];
    /** Vagas concedidas pela classe e trilha, e maior círculo que conjura. */
    slots: number; maxCircle: number; dc: number;
  };
  paranormalSlots: number;
}

export const levelOf = (nex: number) => Math.max(1, NEX_LEVELS.filter((n) => n <= nex).length);
const reached = (nex: number, marks: number[]) => marks.filter((m) => nex >= m).length;

export function compute(b: Build, inventory: InventoryItem[] = []): Derived {
  const cls = CLASSES.find((c) => c.id === b.classId);
  const origin = ORIGINS.find((o) => o.id === b.originId);
  const trail = TRAILS.find((t) => t.id === b.trailId && t.classId === b.classId);
  const a = b.attributes;
  const level = levelOf(b.nex);
  const notes: string[] = [];
  const pending: string[] = [];
  const violations: Violation[] = [];
  const forbid = (key: string, message: string, amount = 1) => violations.push({ key, amount, message });
  const picks = b.paranormal ?? [];
  const affinity = b.nex >= 50 ? (b.affinity ?? '') : '';
  const versatile = b.nex >= 50 ? TRAILS.find((t) => t.id === b.versatile && t.classId === b.classId && t.id !== trail?.id) : undefined;
  const allPowers = [...b.powers, ...picks.flatMap((x) => (x.id === 'expansao-conhecimento' && x.power ? [x.power] : []))];
  const times = (id: string) => picks.filter((x) => x.id === id).length;
  const count = (suffix: string) => b.powers.filter((id) => id.endsWith(suffix)).length;
  const degree = (key: string) => b.skills[key]?.degree ?? 0;
  const skillName = (key: string) => SKILLS.find((s) => s.key === key)?.name ?? key;

  // PV, PE e SAN: p. 24, 28 e 32
  let pv = 0, pe = 0, san = 0, peLimit = level; // limite de PE: tabela 1.2, p. 23
  if (cls) {
    pv = cls.pv[0] + a.vig + (level - 1) * (cls.pv[1] + a.vig);
    pe = cls.pe[0] + a.pre + (level - 1) * (cls.pe[1] + a.pre);
    const initialSan = origin?.id === 'cultista-arrependido' ? Math.floor(cls.san[0] / 2) : cls.san[0]; // p. 18
    // Transcender: o aumento de NEX correspondente não dá Sanidade.
    san = initialSan + Math.max(0, level - 1 - count('.transcender')) * cls.san[1];
  }
  const per5 = Math.floor(b.nex / 5);
  if (origin?.id === 'desgarrado') pv += per5; // p. 18
  if (origin?.id === 'vitima') san += per5; // p. 21
  if (trail?.id === 'tropa-choque' && b.nex >= 10) pv += per5; // p. 27
  if (versatile?.id === 'tropa-choque') pv += per5;
  if (origin?.id === 'universitario') { // p. 21
    pe += 1 + reached(b.nex, [15, 25, 35, 45, 55, 65, 75, 85, 95]);
    peLimit += 1;
  }

  // Poderes paranormais que mudam números (p. 114–116).
  if (cls && times('sangue-de-ferro')) pv += 2 * level;
  if (cls) pe += level * Math.min(2, times('potencial-aprimorado'));

  let defense = 10 + a.agi + b.adjust.defense; // p. 36
  if (times('precognicao')) defense += 2;
  if (origin?.id === 'policial') defense += 2; // p. 20
  if (allPowers.includes('combatente.reflexos-defensivos')) defense += 2; // p. 25

  // Equipamento: capítulo 3.
  const has = (id: string) => allPowers.includes(id);
  const trailAt = (id: string, nex: number) => (trail?.id === id && b.nex >= nex) || (nex === 10 && versatile?.id === id);
  const owned = inventory.map((item) => ({ item, base: CATALOG.find((c) => c.id === item.catalogId) }));
  const items = owned.map(({ item, base }): ItemInfo => {
    const mods = (base ? (item.mods ?? []) : []).filter((id) => MODS.find((m) => m.id === id)?.fits(base!));
    let rank = (base ? base.rank : (item.rank ?? 0)) + mods.length;
    let spaces = base ? base.spaces : item.spaces || 0;
    if (mods.includes('discreta')) spaces -= 1;
    if (mods.includes('reforcada')) spaces += 1;
    if (mods.includes('blindada')) spaces += 1;
    const weapon = !!base?.weapon;
    if (item.discount && !weapon) {
      if (origin?.id === 'engenheiro') rank -= 1; // p. 18
      if (has('especialista.mochila-de-utilidades')) { rank -= 1; spaces -= 1; } // p. 29
    }
    if (item.favorite && weapon && trail?.id === 'aniquilador') rank -= reached(b.nex, [10, 40, 99]); // p. 26
    const general = base && ['equipamento', 'geral'].includes(base.kind);
    if (general && trailAt('tecnico', 40)) rank -= 1; // Remendão, p. 31
    return { rank: Math.max(0, rank), spaces: Math.max(0, spaces) };
  });

  const used = owned.reduce((n, { item }, i) => n + items[i]!.spaces * (item.quantity || 0), 0);
  const strength = a.for + (trailAt('tecnico', 10) ? a.int : 0); // Inventário Otimizado, p. 31
  const backpack = owned.some(({ item }) => item.catalogId === 'mochila-militar' && item.quantity > 0) ? 2 : 0;
  const capacity = (strength > 0 ? strength * 5 : 2) + backpack; // p. 53
  const load = { used, capacity, max: capacity * 2, overloaded: used > capacity };

  const proficient = {
    simples: true,
    tatica: cls?.id === 'combatente',
    pesada: has('combatente.armamento-pesado'),
    leve: cls?.id === 'combatente' || cls?.id === 'especialista',
    protecaoPesada: has('combatente.protecao-pesada'),
  };
  const worn = owned.filter(({ item, base }) => item.equipped && base?.protection && item.quantity > 0);
  let bodyDefense = 0, shieldDefense = 0, resistance = 0, heavy = false, unskilledArmor = false;
  for (const { item, base } of worn) {
    const p = base!.protection!;
    const mods = item.mods ?? [];
    let value = p.defense + (mods.includes('reforcada') ? 2 : 0);
    let rd = mods.includes('blindada') && p.type === 'pesada' ? 5 : p.resistance;
    if (p.type === 'pesada') {
      heavy = true;
      if (has('combatente.tanque-de-guerra')) { value += 2; rd += 2; } // p. 29
    }
    if (p.type === 'escudo') shieldDefense = Math.max(shieldDefense, value);
    else if (value > bodyDefense) { bodyDefense = value; resistance = rd; }
    // Escudo conta como proteção pesada para proficiência (p. 62).
    if (p.type === 'leve' ? !proficient.leve : !proficient.protecaoPesada) unskilledArmor = true;
  }
  if (worn.filter(({ base }) => base!.protection!.type !== 'escudo').length > 1) {
    forbid('inv-armor', 'Há mais de uma proteção vestida; só a melhor foi somada.',
      worn.filter(({ base }) => base!.protection!.type !== 'escudo').length - 1);
  }
  const shields = worn.filter(({ base }) => base!.protection!.type === 'escudo').length;
  if (shields > 1) forbid('inv-shield', 'Só um escudo pode ser empunhado.', shields - 1);
  defense += bodyDefense + shieldDefense - (load.overloaded ? 5 : 0);
  const loadPenalty = (heavy ? 5 : 0) + (load.overloaded ? 5 : 0);
  if (unskilledArmor) notes.push('Proteção sem proficiência: −2d20 em testes de Força e Agilidade (p. 62).');
  if (load.overloaded) notes.push('Sobrecarregado: −5 em Defesa e perícias de carga, −3 m de deslocamento (p. 53).');
  if (used > load.max) forbid('inv-load', `Carga acima do máximo de ${load.max} espaços (p. 53).`, used - load.max);

  const armorPenalty = unskilledArmor ? -2 : 0;

  const attacks = owned.flatMap(({ item, base }): Attack[] => {
    const w = base?.weapon;
    if (!w || item.quantity <= 0) return [];
    const mods = (item.mods ?? []).filter((id) => MODS.find((m) => m.id === id)?.fits(base!));
    const is = (id: string) => mods.includes(id);
    const corpo = w.use === 'corpo';
    const firearm = w.use === 'fogo';
    const longAmmo = firearm && w.ammo === 'Balas longas';
    const skill = corpo ? 'luta' : 'pontaria';
    // Armas ágeis aceitam Agilidade no lugar da Força (p. 59).
    const attribute = corpo ? (w.agile ? Math.max(a.for, a.agi) : a.for) : a.agi;
    const tool = item.favorite && origin?.id === 'operario' ? 1 : 0; // p. 20
    const favorite99 = item.favorite && trailAt('aniquilador', 99);
    const bonus = DEGREE_BONUS[degree(skill)]! + (b.skills[skill]?.bonus ?? 0) + tool +
      (is('certeira') || is('alongada') ? 2 : 0);

    let flat = tool;
    if (corpo || w.use === 'arremesso') flat += w.agile ? Math.max(a.for, a.agi) : a.for;
    if (base!.id === 'arco-composto') flat += a.for;
    if (corpo && origin?.id === 'lutador') flat += 2; // p. 19
    if (firearm && origin?.id === 'militar') flat += 2; // p. 20
    if (firearm && has('especialista.balistica-avancada')) flat += 2; // p. 29
    if (!firearm && has('especialista.ninja-urbano')) flat += 2; // p. 29
    // Armas de fogo também contam como armas de disparo (p. 54).
    if (!corpo && has('combatente.tiro-certeiro')) flat += a.agi; // p. 29
    if (longAmmo && trailAt('atirador', 10)) flat += a.int; // p. 30
    if (is('cruel')) flat += 2;

    const extraDice = (corpo && has('combatente.golpe-pesado') ? 1 : 0) + (is('calibre-grosso') ? 1 : 0) + (favorite99 ? 1 : 0);
    const damageDice = w.damage.split('/').map((part) => {
      const [n, faces] = part.split('d').map(Number) as [number, number];
      return { count: n + extraDice, faces, flat };
    });
    const damage = damageDice
      .map((d) => `${d.count}d${d.faces}${flat ? (flat > 0 ? `+${flat}` : `${flat}`) : ''}`)
      .join(' / ');

    const margin = tool + (is('perigosa') || is('mira-laser') ? 2 : 0) + (favorite99 ? 2 : 0) +
      (corpo && trailAt('guerreiro', 10) ? 2 : 0); // Técnica Letal, p. 27
    const threat = w.threat - margin;
    const range = is('mira-telescopica') ? Math.min(4, w.range + 1) : w.range;

    const canUse = proficient[w.proficiency] ||
      (w.proficiency === 'tatica' && ((firearm && has('especialista.balistica-avancada')) ||
        (!firearm && has('especialista.ninja-urbano')))) ||
      (longAmmo && trailAt('atirador', 10)) ||
      (tool === 1 && w.proficiency !== 'pesada');
    const notes: string[] = [];
    if (!canUse) notes.push('Sem proficiência: −2d20 no ataque');
    if (w.grip === 'duas') notes.push('Duas mãos');
    if (w.ammo) notes.push(`Munição: ${w.ammo}`);
    if (is('ferrolho') || ['submetralhadora', 'fuzil-de-assalto', 'metralhadora'].includes(base!.id)) notes.push('Automática');

    // Motosserra impõe −O no ataque (p. 58).
    const penalty = (canUse ? 0 : -2) + armorPenalty + (base!.id === 'motosserra' ? -1 : 0);

    return [{
      name: item.name || base!.name,
      penalty,
      threat: Math.min(20, threat),
      multiplier: w.multiplier,
      damageDice,
      explodes: base!.id === 'motosserra',
      skill: corpo ? 'Luta' : 'Pontaria',
      dice: attribute === 0 ? 2 : attribute,
      takeWorst: attribute === 0,
      bonus,
      damage,
      critical: `${threat < 20 ? threat : 20}/x${w.multiplier}`,
      range: RANGE_NAMES[range]!,
      type: w.type,
      notes,
    }];
  });

  const patent = patentOf(b.prestige ?? 0);
  const ranks = [1, 2, 3, 4].map((rank) =>
    owned.reduce((n, { item }, i) => n + (items[i]!.rank === rank ? item.quantity || 0 : 0), 0));
  ranks.forEach((n, i) => {
    if (n > patent.limits[i]!) {
      forbid(`inv-rank-${i + 1}`, `${n} itens de categoria ${RANK_NAMES[i + 1]}; ${patent.name} pode levar ${patent.limits[i]} (p. 52).`, n - patent.limits[i]!);
    }
  });
  const aboveMax = owned.reduce((n, { item }, i) => n + (items[i]!.rank > 4 ? item.quantity || 0 : 0), 0);
  if (aboveMax) forbid('inv-rank-max', 'Há item acima da categoria IV.', aboveMax);

  const skills = SKILLS.map((s): SkillResult => {
    const value = a[s.attribute];
    let paranormal = 0;
    if (times('sensitivo') && ['diplomacia', 'intimidacao', 'intuicao'].includes(s.key)) paranormal += 5;
    if (times('visao-do-oculto') && s.key === 'percepcao') paranormal += 5;
    if (times('precognicao') && ['fortitude', 'reflexos', 'vontade'].includes(s.key)) paranormal += 2;
    if (times('sangue-de-ferro') > 1 && s.key === 'fortitude') paranormal += 5;
    return {
      key: s.key,
      dice: value === 0 ? 2 : value,
      takeWorst: value === 0,
      bonus: DEGREE_BONUS[degree(s.key)]! + (b.skills[s.key]?.bonus ?? 0) + paranormal - (s.loadPenalty ? loadPenalty : 0),
      usable: !s.trainedOnly || degree(s.key) > 0,
      penalty: s.attribute === 'for' || s.attribute === 'agi' ? armorPenalty : 0,
    };
  });

  const features: Derived['features'] = [];
  if (origin) features.push({ source: 'Origem', name: origin.power, page: origin.page });
  if (cls?.id === 'combatente') {
    const tier = 1 + reached(b.nex, [25, 55, 85]);
    features.push({ source: 'Classe', name: `Ataque Especial (${tier + 1} PE, +${tier * 5})`, page: 24 });
  }
  if (cls?.id === 'especialista') {
    const tier = reached(b.nex, [25, 55, 85]);
    features.push({ source: 'Classe', name: 'Eclético', page: 28 });
    features.push({ source: 'Classe', name: `Perito (${2 + tier} PE, +1d${6 + tier * 2})`, page: 28 });
    if (b.nex >= 40) features.push({ source: 'Classe', name: `Engenhosidade (${b.nex >= 75 ? 'expert' : 'veterano'})`, page: 30 });
  }
  if (cls?.id === 'ocultista') {
    features.push({ source: 'Classe', name: `Escolhido pelo Outro Lado (até ${1 + reached(b.nex, [25, 55, 85])}º círculo)`, page: 32 });
  }
  if (versatile) features.push({ source: `Versatilidade (${versatile.name})`, name: versatile.abilities[0], page: versatile.page });
  if (trail) {
    trail.abilities.forEach((name, i) => {
      if (b.nex >= TRAIL_NEX[i]!) features.push({ source: trail.name, name, page: trail.page });
    });
  }

  // O que as regras não permitem (violations) e o que ainda falta (pending).
  const values = Object.values(a);
  const increases = reached(b.nex, [20, 50, 80, 95]);
  const total = values.reduce((x, y) => x + y, 0);
  const points = 9 + increases;
  if (total > points) forbid('attr-sum', `Soma dos atributos é ${total}; pelas regras seria ${points} neste NEX (p. 14).`, total - points);
  if (total < points) pending.push(`Soma dos atributos é ${total}; faltam ${points - total} pontos (p. 14).`);
  const zeros = values.filter((v) => v === 0).length;
  if (zeros > 1) forbid('attr-zero', 'Só um atributo pode ser reduzido a 0 na criação (p. 14).', zeros - 1);
  for (const [key, v] of Object.entries(a)) {
    const max = b.nex < 20 ? 3 : 5;
    if (v > max) forbid(`attr-max-${key}`, `${ATTRIBUTES[key as AttributeKey]} ${v} passa do máximo ${max} neste NEX.`, v - max);
  }
  if (!cls) pending.push('Escolha a classe para calcular PV, PE e SAN.');
  if (!origin) pending.push('Escolha a origem.');
  if (b.trailId && !trail) forbid('trail-class', 'A trilha escolhida não é desta classe.');
  if (b.trailId && b.nex < 10) forbid('trail-nex', 'A trilha é escolhida em NEX 10%.');
  if (cls && b.nex >= 10 && !b.trailId) pending.push('Falta escolher a trilha (NEX 10%).');
  if (trail?.requires && degree(trail.requires) === 0) forbid('trail-req', `${trail.name} exige treino em ${skillName(trail.requires)}.`);
  if (b.versatile && !versatile) forbid('versatile', 'Versatilidade: escolha outra trilha da própria classe, a partir de NEX 50%.');
  if (versatile?.requires && degree(versatile.requires) === 0) forbid('versatile-req', `${versatile.name} exige treino em ${skillName(versatile.requires)}.`);
  for (const key of origin?.skills ?? []) {
    if (degree(key) === 0) pending.push(`A origem treina ${skillName(key)}.`);
  }
  for (const options of cls?.requiredSkills ?? []) {
    if (!options.some((k) => degree(k) > 0)) pending.push(`A classe exige treino em ${options.map(skillName).join(' ou ')}.`);
  }

  const training = allPowers.filter((id) => id.endsWith('.treinamento-em-pericia')).length;
  const trained = SKILLS.filter((s) => degree(s.key) > 0).length;
  if (cls && origin) {
    const base = 2 + cls.requiredSkills.length + cls.freeSkills + a.int;
    // Treinamento em Perícia pode treinar (ou elevar) duas perícias.
    const max = base + training * 2;
    const text = `Há ${trained} perícias treinadas; o esperado é ${base}${training ? ` a ${max}` : ''} (p. 39).`;
    if (trained > max) forbid('trained-max', text, trained - max);
    if (trained < base) pending.push(text);
  } else if (trained > 0 && cls) {
    const max = 2 + cls.requiredSkills.length + cls.freeSkills + a.int + training * 2;
    if (trained > max) forbid('trained-max', `Há ${trained} perícias treinadas; o máximo é ${max}.`, trained - max);
  }
  const steps = SKILLS.reduce((sum, s) => sum + Math.max(0, degree(s.key) - 1), 0);
  const allowed = (cls ? reached(b.nex, [35, 70]) * (cls.degreeUpgrades + a.int) : 0) + (b.nex >= 35 ? training * 2 : 0);
  if (steps > allowed) forbid('degree-steps', `Há ${steps} aumentos de grau de treinamento; o máximo neste NEX é ${allowed}.`, steps - allowed);
  const veterans = SKILLS.filter((s) => degree(s.key) >= 2).length;
  if (b.nex < 35 && veterans) forbid('degree-veteran', 'Veterano só a partir de NEX 35%.', veterans);
  const experts = SKILLS.filter((s) => degree(s.key) === 3).length;
  if (b.nex < 70 && experts) forbid('degree-expert', 'Expert só a partir de NEX 70%.', experts);

  // Poderes de classe
  const slots = reached(b.nex, [15, 30, 45, 60, 75, 90]) + (b.nex >= 50 ? 1 : 0); // +1: versatilidade
  const usedSlots = b.powers.length + (b.versatile ? 1 : 0);
  if (usedSlots > slots) forbid('power-slots', `Há ${usedSlots} poderes de classe; o máximo neste NEX é ${slots}.`, usedSlots - slots);
  if (usedSlots < slots) pending.push(`Falta escolher ${slots - usedSlots} poder(es) de classe.`);
  const seen = new Set<string>();
  const expanded = allPowers.slice(b.powers.length);
  allPowers.forEach((id, index) => {
    const p = POWERS.find((x) => x.id === id);
    const fromExpansion = index >= b.powers.length;
    if (!p || (fromExpansion ? p.classId === cls?.id : p.classId !== cls?.id)) {
      forbid(`power-class-${id}`, fromExpansion ? 'Expansão de Conhecimento dá um poder de outra classe.' : 'Há um poder que não é desta classe.');
      return;
    }
    if (seen.has(id) && !p.repeatable) forbid(`power-dup-${id}`, `${p.name} não pode ser escolhido duas vezes.`);
    seen.add(id);
    const unmet =
      Object.entries(p.attributes ?? {}).some(([k, v]) => a[k as AttributeKey] < v) ||
      (p.skills ?? []).some((req) => !req.split('|').some((k) => degree(k) > 0)) ||
      (p.nex !== undefined && b.nex < p.nex) ||
      (p.power !== undefined && !allPowers.includes(p.power));
    if (unmet) forbid(`power-req-${id}`, `${p.name}: pré-requisito não cumprido (p. ${p.page}).`);
  });
  if (expanded.includes('ocultista.transcender') || expanded.some((id) => id.endsWith('.transcender'))) {
    forbid('expansion-transcend', 'Expansão de Conhecimento não pode escolher Transcender.');
  }

  // Afinidade e poderes paranormais (p. 110 e 114)
  if (b.affinity && b.nex < 50) forbid('affinity', 'A afinidade é escolhida em NEX 50%.');
  if (b.nex >= 50 && !b.affinity) pending.push('Falta escolher o elemento de afinidade (NEX 50%).');
  const transcends = b.powers.filter((id) => id.endsWith('.transcender')).length;
  const paranormalSlots = transcends + (origin?.id === 'cultista-arrependido' ? 1 : 0);
  if (picks.length > paranormalSlots) {
    forbid('paranormal-slots', `Há ${picks.length} poderes paranormais; você tem direito a ${paranormalSlots} (Transcender).`, picks.length - paranormalSlots);
  }
  if (picks.length < paranormalSlots) pending.push(`Falta escolher ${paranormalSlots - picks.length} poder(es) paranormal(is).`);
  const ritualOf = (id: string | undefined) => RITUALS.find((r) => r.id === id);
  const elementOf = (pick: ParanormalPick) => pick.id === 'aprender-ritual'
    ? ritualOf(pick.ritual)?.element
    : pick.id === 'resistir-elemento' ? pick.element : PARANORMAL.find((x) => x.id === pick.id)?.element;
  const done = new Map<string, number>();
  picks.forEach((pick, index) => {
    const power = PARANORMAL.find((x) => x.id === pick.id);
    if (!power) { forbid(`paranormal-${pick.id}`, 'Poder paranormal desconhecido.'); return; }
    if (power.requires) {
      const others = picks.filter((other, i) => i !== index && elementOf(other) === power.element).length;
      if (others < power.requires) {
        forbid(`paranormal-req-${pick.id}`, `${power.name} exige ${ELEMENTS[power.element!]} ${power.requires}.`, power.requires - others);
      }
    }
    if (pick.id === 'resistir-elemento' && !pick.element) pending.push('Resistir a Elemento: escolha o elemento.');
    if (pick.id === 'expansao-conhecimento' && !pick.power) pending.push('Expansão de Conhecimento: escolha o poder.');
    if (pick.id === 'aprender-ritual') {
      if (!pick.ritual) pending.push('Aprender Ritual: escolha o ritual.');
      return; // pode repetir
    }
    const key = pick.id === 'resistir-elemento' ? `${pick.id}-${pick.element ?? ''}` : pick.id;
    const n = (done.get(key) ?? 0) + 1;
    done.set(key, n);
    // Com afinidade, um poder do elemento pode ser escolhido uma segunda vez.
    const limit = affinity && elementOf(pick) === affinity ? 2 : 1;
    if (n > limit) forbid(`paranormal-dup-${key}`, `${power.name} só pode ser escolhido ${limit === 2 ? 'duas vezes' : 'uma vez (a segunda exige afinidade)'}.`);
  });

  // Rituais: cada vaga tem um círculo máximo (p. 32, 35, 114 e 119).
  const circle = cls?.id === 'ocultista' ? 1 + reached(b.nex, [25, 55, 85]) : 0;
  const vacancies: number[] = [];
  if (cls?.id === 'ocultista') {
    vacancies.push(1, 1, 1);
    // Um ritual a cada avanço de NEX, do círculo disponível naquele momento.
    for (let l = 2; l <= level; l++) vacancies.push(l >= 17 ? 4 : l >= 11 ? 3 : l >= 5 ? 2 : 1);
    if (trailAt('graduado', 10)) {
      vacancies.push(1);
      for (let c = 2; c <= (trail?.id === 'graduado' ? circle : 1); c++) vacancies.push(c);
    }
    if (trailAt('graduado', 40)) {
      for (let i = 0; i < a.int; i++) vacancies.push(2);
      for (let c = 3; c <= circle; c++) vacancies.push(c);
    }
  }
  const known: Derived['rituals']['known'] = [];
  for (const t of TRAILS) {
    const ritual = RITUALS.find((r) => r.trail === t.id);
    if (ritual && trailAt(t.id, 99)) known.push({ ritual, source: t.name });
  }
  const blade = trailAt('lamina', 10);
  const own = (b.rituals ?? []).flatMap((id) => ritualOf(id) ?? []);
  // Lâmina Maldita ensina um Amaldiçoar Arma que não gasta vaga.
  const gift = blade ? own.find((r) => r.id.startsWith('amaldicoar-arma')) : undefined;
  for (const ritual of own) known.push({ ritual, source: ritual === gift ? 'Lâmina Maldita' : 'Classe' });
  if (blade && !gift) pending.push('Lâmina Maldita: escolha o elemento de Amaldiçoar Arma na lista de rituais.');
  const paid = own.filter((r) => r !== gift);
  for (let c = 1; c <= 4; c++) {
    const need = paid.filter((r) => r.circle >= c).length;
    const room = vacancies.filter((v) => v >= c).length;
    if (need > room) {
      forbid(`ritual-circle-${c}`, c === 1
        ? `Há ${need} rituais de classe; o máximo é ${room}.`
        : `Há ${need} rituais de ${c}º círculo ou maior; cabem ${room} neste NEX.`, need - room);
    }
  }
  if (paid.length < vacancies.length) pending.push(`Você ainda pode aprender ${vacancies.length - paid.length} ritual(is) da classe.`);
  const learned = picks.flatMap((x) => (x.id === 'aprender-ritual' ? (ritualOf(x.ritual) ?? []) : []));
  for (const ritual of learned) known.push({ ritual, source: 'Aprender Ritual' });
  const intLimit = times('aprender-ritual') - a.int;
  if (intLimit > 0) forbid('ritual-int', `Aprender Ritual ensina no máximo ${a.int} ritual(is) (Intelecto).`, intLimit);
  const learnCircle = 1 + reached(b.nex, [45, 75]);
  for (const r of learned) {
    if (r.circle > learnCircle) forbid(`ritual-learn-${r.id}`, `${r.name}: Aprender Ritual alcança o ${learnCircle}º círculo neste NEX.`, r.circle - learnCircle);
  }
  for (const r of [...own, ...learned]) {
    if (r.trail) forbid(`ritual-trail-${r.id}`, `${r.name} só é aprendido pela trilha (NEX 99%).`);
  }
  const names = known.map((k) => k.ritual.id);
  for (const id of new Set(names)) {
    const extra = names.filter((x) => x === id).length - 1;
    if (extra) forbid(`ritual-dup-${id}`, `${ritualOf(id)!.name} foi aprendido mais de uma vez.`, extra);
  }

  return {
    level,
    pvMax: Math.max(0, pv + b.adjust.pv),
    peMax: Math.max(0, pe + b.adjust.pe),
    sanMax: Math.max(0, san + b.adjust.san),
    peLimit,
    defense,
    movement: Math.max(0, 9 + b.adjust.movement - (load.overloaded ? 3 : 0)), // p. 36 e 53
    skills,
    armorPenalty,
    attacks,
    items,
    load,
    patent: { name: patent.name, credit: patent.credit, limits: patent.limits, used: ranks },
    resistance,
    // O bônus de Universitário no limite de PE não conta para a DT (p. 21).
    abilityDc: Object.fromEntries(
      Object.entries(a).map(([k, v]) => [k, 10 + level + v]),
    ) as Record<AttributeKey, number>,
    features,
    warnings: [...violations.map((v) => v.message), ...pending, ...notes],
    violations,
    pending,
    rituals: {
      known, slots: vacancies.length,
      maxCircle: Math.max(circle, learned.length ? learnCircle : 0, ...known.map((k) => k.ritual.circle)),
      dc: 10 + level + a.pre + (trailAt('graduado', 65) ? 5 : 0),
    },
    paranormalSlots,
  };
}
