// Capítulo 3 (e condições do capítulo 4). Só nomes e números; `page` = página impressa.

export type ItemKind = 'arma' | 'protecao' | 'equipamento' | 'geral' | 'amaldicoado' | 'componente';
export type Proficiency = 'simples' | 'tatica' | 'pesada';
export interface Weapon {
  proficiency: Proficiency;
  use: 'corpo' | 'arremesso' | 'disparo' | 'fogo';
  grip: 'leve' | 'uma' | 'duas';
  damage: string;
  threat: number; // 20 = só no 20 natural
  multiplier: number;
  range: number; // 0 sem alcance, 1 curto, 2 médio, 3 longo, 4 extremo
  type: string;
  agile?: boolean;
  ammo?: string;
}
export interface Protection { type: 'leve' | 'pesada' | 'escudo'; defense: number; resistance: number }
export interface CatalogItem {
  id: string; name: string; kind: ItemKind; rank: number; spaces: number; page: number;
  weapon?: Weapon; protection?: Protection;
}

export const RANK_NAMES = ['0', 'I', 'II', 'III', 'IV'];
export const RANGE_NAMES = ['—', 'Curto', 'Médio', 'Longo', 'Extremo']; // p. 55

const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
type W = [name: string, rank: number, damage: string, threat: number, mult: number, range: number, type: string, spaces: number, extra?: Partial<Weapon>];
const weapons = (proficiency: Proficiency, use: Weapon['use'], grip: Weapon['grip'], list: W[]): CatalogItem[] =>
  list.map(([name, rank, damage, threat, multiplier, range, type, spaces, extra]) => ({
    id: slug(name), name, kind: 'arma', rank, spaces, page: proficiency === 'simples' || (use === 'corpo' && grip !== 'duas') ? 56 : 57,
    weapon: { proficiency, use, grip, damage, threat, multiplier, range, type, ...extra },
  }));
const simple = (kind: ItemKind, page: number, list: [string, number, number][]): CatalogItem[] =>
  list.map(([name, rank, spaces]) => ({ id: slug(name), name, kind, rank, spaces, page }));
const agile = { agile: true };

export const KIND_NAMES: Record<ItemKind, string> = {
  arma: 'Armas', protecao: 'Proteções', equipamento: 'Acessórios', geral: 'Itens gerais',
  amaldicoado: 'Itens paranormais', componente: 'Munição e componentes',
};

/** Resumo de um item do catálogo em uma linha. */
export function describeItem(item: CatalogItem): string {
  const parts = [`Categoria ${RANK_NAMES[item.rank]}`, `${item.spaces} espaço(s)`];
  const w = item.weapon;
  if (w) parts.push(`dano ${w.damage} ${w.type}`, `crítico ${w.threat < 20 ? w.threat : 20}/x${w.multiplier}`, `alcance ${RANGE_NAMES[w.range]!.toLowerCase()}`);
  if (item.protection) parts.push(`+${item.protection.defense} em Defesa`);
  parts.push(`livro p. ${item.page}`);
  return parts.join(' · ');
}

export const CATALOG: CatalogItem[] = [ // tabelas 3.3 (p. 56-57), 3.4, 3.6, 3.8 e 3.10
  ...weapons('simples', 'corpo', 'leve', [
    ['Faca', 0, '1d4', 19, 2, 1, 'C', 1, agile], ['Martelo', 0, '1d6', 20, 2, 0, 'I', 1], ['Punhal', 0, '1d4', 20, 3, 0, 'P', 1, agile],
  ]),
  ...weapons('simples', 'corpo', 'uma', [
    ['Bastão', 0, '1d6/1d8', 20, 2, 0, 'I', 1], ['Machete', 0, '1d6', 19, 2, 0, 'C', 1], ['Lança', 0, '1d6', 20, 2, 1, 'P', 1],
  ]),
  ...weapons('simples', 'corpo', 'duas', [['Cajado', 0, '1d6/1d6', 20, 2, 0, 'I', 2, agile]]),
  ...weapons('simples', 'disparo', 'duas', [
    ['Arco', 0, '1d6', 20, 3, 2, 'P', 2, { ammo: 'Flechas' }], ['Besta', 0, '1d8', 19, 2, 2, 'P', 2, { ammo: 'Flechas' }],
  ]),
  ...weapons('simples', 'fogo', 'leve', [
    ['Pistola', 1, '1d12', 18, 2, 1, 'B', 1, { ammo: 'Balas curtas' }], ['Revólver', 1, '2d6', 19, 3, 1, 'B', 1, { ammo: 'Balas curtas' }],
  ]),
  ...weapons('simples', 'fogo', 'duas', [['Fuzil de caça', 1, '2d8', 19, 3, 2, 'B', 2, { ammo: 'Balas longas' }]]),
  ...weapons('tatica', 'corpo', 'leve', [['Machadinha', 0, '1d6', 20, 3, 1, 'C', 1], ['Nunchaku', 0, '1d8', 20, 2, 0, 'I', 1, agile]]),
  ...weapons('tatica', 'corpo', 'uma', [
    ['Corrente', 0, '1d8', 20, 2, 0, 'I', 1], ['Espada', 1, '1d8/1d10', 19, 2, 0, 'C', 1], ['Florete', 1, '1d6', 18, 2, 0, 'C', 1, agile],
    ['Machado', 1, '1d8', 20, 3, 0, 'C', 1], ['Maça', 1, '2d4', 20, 2, 0, 'I', 1],
  ]),
  ...weapons('tatica', 'corpo', 'duas', [
    ['Acha', 1, '1d12', 20, 3, 0, 'C', 2], ['Gadanho', 1, '2d4', 20, 4, 0, 'C', 2], ['Katana', 1, '1d10', 19, 2, 0, 'C', 2, agile],
    ['Marreta', 1, '3d4', 20, 2, 0, 'I', 2], ['Montante', 1, '2d6', 19, 2, 0, 'C', 2], ['Motosserra', 1, '3d6', 20, 2, 0, 'C', 2],
  ]),
  ...weapons('tatica', 'disparo', 'duas', [
    ['Arco composto', 1, '1d10', 20, 3, 2, 'P', 2, { ammo: 'Flechas' }], ['Balestra', 1, '1d12', 19, 2, 2, 'P', 2, { ammo: 'Flechas' }],
  ]),
  ...weapons('tatica', 'fogo', 'uma', [['Submetralhadora', 1, '2d6', 19, 3, 1, 'B', 1, { ammo: 'Balas curtas' }]]),
  ...weapons('tatica', 'fogo', 'duas', [
    ['Espingarda', 1, '4d6', 20, 3, 1, 'B', 2, { ammo: 'Cartuchos' }], ['Fuzil de assalto', 2, '2d10', 19, 3, 2, 'B', 2, { ammo: 'Balas longas' }],
    ['Fuzil de precisão', 3, '2d10', 19, 3, 3, 'B', 2, { ammo: 'Balas longas' }],
  ]),
  ...weapons('pesada', 'fogo', 'duas', [
    ['Bazuca', 3, '10d8', 20, 2, 2, 'I', 2, { ammo: 'Foguete' }], ['Lança-chamas', 3, '6d6', 20, 2, 1, 'Fogo', 2, { ammo: 'Combustível' }],
    ['Metralhadora', 2, '2d12', 19, 3, 2, 'B', 2, { ammo: 'Balas longas' }],
  ]),
  ...simple('componente', 59, [['Balas curtas', 0, 1], ['Balas longas', 1, 1], ['Cartuchos', 1, 1], ['Combustível', 1, 1], ['Flechas', 0, 1], ['Foguete', 1, 1]]),
  { id: 'protecao-leve', name: 'Proteção leve', kind: 'protecao', rank: 1, spaces: 2, page: 62, protection: { type: 'leve', defense: 5, resistance: 0 } },
  { id: 'protecao-pesada', name: 'Proteção pesada', kind: 'protecao', rank: 2, spaces: 5, page: 62, protection: { type: 'pesada', defense: 10, resistance: 2 } },
  { id: 'escudo', name: 'Escudo', kind: 'protecao', rank: 1, spaces: 2, page: 62, protection: { type: 'escudo', defense: 2, resistance: 0 } },
  ...simple('equipamento', 63, [['Kit de perícia', 0, 1], ['Utensílio', 1, 1], ['Vestimenta', 1, 1]]),
  ...simple('geral', 63, [
    ['Granada de atordoamento', 0, 1], ['Granada de fragmentação', 1, 1], ['Granada de fumaça', 0, 1], ['Granada incendiária', 1, 1],
    ['Mina antipessoal', 1, 1], ['Algemas', 0, 1], ['Arpéu', 0, 1], ['Bandoleira', 1, 1], ['Binóculos', 0, 1], ['Bloqueador de sinal', 1, 1],
    ['Cicatrizante', 1, 1], ['Corda', 0, 1], ['Equipamento de sobrevivência', 0, 2], ['Lanterna tática', 1, 1], ['Máscara de gás', 0, 1],
    ['Mochila militar', 1, 0], ['Óculos de visão térmica', 1, 1], ['Pé de cabra', 0, 1], ['Pistola de dardos', 1, 1],
    ['Pistola sinalizadora', 0, 1], ['Soqueira', 0, 1], ['Spray de pimenta', 1, 1], ['Taser', 1, 1], ['Traje hazmat', 1, 2],
  ]),
  ...simple('amaldicoado', 67, [
    ['Amarras de elemento', 2, 1], ['Câmera de aura paranormal', 2, 1], ['Componentes ritualísticos', 0, 1],
    ['Emissor de pulsos paranormais', 2, 1], ['Escuta de ruídos paranormais', 2, 1], ['Medidor de estabilidade da membrana', 2, 1],
    ['Scanner de manifestação paranormal', 2, 1],
  ]),
];

/** Modificações: cada uma sobe a categoria em I (p. 60-64). */
export interface Mod { id: string; name: string; page: number; fits: (item: CatalogItem) => boolean }
const melee = (i: CatalogItem) => !!i.weapon && i.weapon.use !== 'fogo';
const fire = (i: CatalogItem) => i.weapon?.use === 'fogo';
const bullets = (i: CatalogItem) => i.id === 'balas-curtas' || i.id === 'balas-longas';
const armor = (type: Protection['type']) => (i: CatalogItem) => i.protection?.type === type;
const accessory = (i: CatalogItem) => i.kind === 'equipamento';
const mod = (id: string, name: string, page: number, fits: Mod['fits']): Mod => ({ id, name, page, fits });
export const MODS: Mod[] = [
  mod('certeira', 'Certeira', 60, melee), mod('cruel', 'Cruel', 60, melee), mod('perigosa', 'Perigosa', 60, melee),
  mod('alongada', 'Alongada', 60, fire), mod('calibre-grosso', 'Calibre grosso', 60, fire),
  mod('compensador', 'Compensador', 60, fire), mod('ferrolho', 'Ferrolho automático', 60, fire),
  mod('mira-laser', 'Mira laser', 60, fire), mod('mira-telescopica', 'Mira telescópica', 60, fire),
  mod('silenciador', 'Silenciador', 60, fire), mod('visao-calor', 'Visão de calor', 60, fire),
  mod('discreta', 'Discreta', 60, (i) => !!i.weapon || armor('leve')(i) || accessory(i)),
  mod('tatica', 'Tática', 60, (i) => !!i.weapon),
  mod('dum-dum', 'Dum dum', 60, bullets), mod('explosiva', 'Explosiva', 60, bullets),
  mod('antibombas', 'Antibombas', 62, armor('pesada')), mod('blindada', 'Blindada', 62, armor('pesada')),
  mod('reforcada', 'Reforçada', 62, (i) => !!i.protection),
  mod('aprimorado', 'Aprimorado', 64, accessory), mod('funcao-adicional', 'Função adicional', 64, accessory),
  mod('instrumental', 'Instrumental', 64, accessory),
];

export const PATENTS = [ // tabela 3.1, p. 52; limites para as categorias I a IV
  { pp: 0, name: 'Recruta', credit: 'Baixo', limits: [2, 0, 0, 0] },
  { pp: 20, name: 'Operador', credit: 'Médio', limits: [3, 1, 0, 0] },
  { pp: 50, name: 'Agente especial', credit: 'Médio', limits: [3, 2, 1, 0] },
  { pp: 100, name: 'Oficial de operações', credit: 'Alto', limits: [3, 3, 2, 1] },
  { pp: 200, name: 'Agente de elite', credit: 'Ilimitado', limits: [3, 3, 3, 2] },
];
export const patentOf = (pp: number) => [...PATENTS].reverse().find((p) => pp >= p.pp) ?? PATENTS[0]!;

/** Dormir (PV e PE) e relaxar (SAN): limite de PE × condição do descanso (p. 92-93). */
export const REST_CONDITIONS = [
  { id: 'precaria', name: 'Precária', factor: 0.5 }, { id: 'normal', name: 'Normal', factor: 1 },
  { id: 'confortavel', name: 'Confortável', factor: 2 }, { id: 'luxuosa', name: 'Luxuosa', factor: 3 },
];
