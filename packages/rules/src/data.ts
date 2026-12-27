// Ordem Paranormal RPG, livro básico v1.3. `page` = página impressa no livro.
// Só nomes e números: o texto das habilidades fica no livro.

export type AttributeKey = 'agi' | 'for' | 'int' | 'pre' | 'vig';
export const ATTRIBUTES: Record<AttributeKey, string> = {
  agi: 'Agilidade', for: 'Força', int: 'Intelecto', pre: 'Presença', vig: 'Vigor',
}; // p. 14-15

export const NEX_LEVELS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99]; // p. 23
export const DEGREE_BONUS = [0, 5, 10, 15]; // p. 40
export const DEGREE_NAMES = ['Destreinado', 'Treinado', 'Veterano', 'Expert'];

export interface Skill {
  key: string; name: string; attribute: AttributeKey;
  trainedOnly: boolean; loadPenalty: boolean; kit: boolean;
}
const sk = (key: string, name: string, attribute: AttributeKey, flags = ''): Skill => ({
  key, name, attribute,
  trainedOnly: flags.includes('T'), loadPenalty: flags.includes('C'), kit: flags.includes('K'),
});
export const SKILLS: Skill[] = [ // p. 41
  sk('acrobacia', 'Acrobacia', 'agi', 'C'), sk('adestramento', 'Adestramento', 'pre', 'T'),
  sk('artes', 'Artes', 'pre', 'T'), sk('atletismo', 'Atletismo', 'for'),
  sk('atualidades', 'Atualidades', 'int'), sk('ciencias', 'Ciências', 'int', 'T'),
  sk('crime', 'Crime', 'agi', 'TCK'), sk('diplomacia', 'Diplomacia', 'pre'),
  sk('enganacao', 'Enganação', 'pre', 'K'), sk('fortitude', 'Fortitude', 'vig'),
  sk('furtividade', 'Furtividade', 'agi', 'C'), sk('iniciativa', 'Iniciativa', 'agi'),
  sk('intimidacao', 'Intimidação', 'pre'), sk('intuicao', 'Intuição', 'pre'),
  sk('investigacao', 'Investigação', 'int'), sk('luta', 'Luta', 'for'),
  sk('medicina', 'Medicina', 'int', 'K'), sk('ocultismo', 'Ocultismo', 'int', 'T'),
  sk('percepcao', 'Percepção', 'pre'), sk('pilotagem', 'Pilotagem', 'agi', 'T'),
  sk('pontaria', 'Pontaria', 'agi'), sk('profissao', 'Profissão', 'int', 'T'),
  sk('reflexos', 'Reflexos', 'agi'), sk('religiao', 'Religião', 'pre', 'T'),
  sk('sobrevivencia', 'Sobrevivência', 'int'), sk('tatica', 'Tática', 'int', 'T'),
  sk('tecnologia', 'Tecnologia', 'int', 'TK'), sk('vontade', 'Vontade', 'pre'),
];

export interface Origin { id: string; name: string; skills: string[]; power: string; page: number }
const or = (id: string, name: string, skills: string, power: string, page: number): Origin => ({
  id, name, skills: skills ? skills.split(' ') : [], power, page,
});
export const ORIGINS: Origin[] = [ // tabela 1.1, p. 19
  or('academico', 'Acadêmico', 'ciencias investigacao', 'Saber é Poder', 16),
  or('agente-saude', 'Agente de Saúde', 'intuicao medicina', 'Técnica Medicinal', 16),
  or('amnesico', 'Amnésico', '', 'Vislumbres do Passado', 16),
  or('artista', 'Artista', 'artes enganacao', 'Magnum Opus', 17),
  or('atleta', 'Atleta', 'acrobacia atletismo', '110%', 17),
  or('chef', 'Chef', 'fortitude profissao', 'Ingrediente Secreto', 17),
  or('criminoso', 'Criminoso', 'crime furtividade', 'O Crime Compensa', 17),
  or('cultista-arrependido', 'Cultista Arrependido', 'ocultismo religiao', 'Traços do Outro Lado', 18),
  or('desgarrado', 'Desgarrado', 'fortitude sobrevivencia', 'Calejado', 18),
  or('engenheiro', 'Engenheiro', 'profissao tecnologia', 'Ferramenta Favorita', 18),
  or('executivo', 'Executivo', 'diplomacia profissao', 'Processo Otimizado', 18),
  or('investigador', 'Investigador', 'investigacao percepcao', 'Faro para Pistas', 19),
  or('lutador', 'Lutador', 'luta reflexos', 'Mão Pesada', 19),
  or('magnata', 'Magnata', 'diplomacia pilotagem', 'Patrocinador da Ordem', 20),
  or('mercenario', 'Mercenário', 'iniciativa intimidacao', 'Posição de Combate', 20),
  or('militar', 'Militar', 'pontaria tatica', 'Para Bellum', 20),
  or('operario', 'Operário', 'fortitude profissao', 'Ferramenta de Trabalho', 20),
  or('policial', 'Policial', 'percepcao pontaria', 'Patrulha', 20),
  or('religioso', 'Religioso', 'religiao vontade', 'Acalentar', 20),
  or('servidor-publico', 'Servidor Público', 'intuicao vontade', 'Espírito Cívico', 20),
  or('teorico-conspiracao', 'Teórico da Conspiração', 'investigacao ocultismo', 'Eu Já Sabia', 21),
  or('ti', 'T.I.', 'investigacao tecnologia', 'Motor de Busca', 21),
  or('trabalhador-rural', 'Trabalhador Rural', 'adestramento sobrevivencia', 'Desbravador', 21),
  or('trambiqueiro', 'Trambiqueiro', 'crime enganacao', 'Impostor', 21),
  or('universitario', 'Universitário', 'atualidades investigacao', 'Dedicação', 21),
  or('vitima', 'Vítima', 'reflexos vontade', 'Cicatrizes Psicológicas', 21),
];

export type ClassId = 'combatente' | 'especialista' | 'ocultista';
export interface CharClass {
  id: ClassId; name: string; page: number;
  pv: [initial: number, perLevel: number];
  pe: [initial: number, perLevel: number];
  san: [initial: number, perLevel: number];
  /** Perícias de cada linha: uma das opções precisa estar treinada. */
  requiredSkills: string[][];
  freeSkills: number; // + Intelecto
  degreeUpgrades: number; // + Intelecto, em NEX 35% e 70%
  proficiencies: string;
}
export const CLASSES: CharClass[] = [
  { id: 'combatente', name: 'Combatente', page: 24, pv: [20, 4], pe: [2, 2], san: [12, 3],
    requiredSkills: [['luta', 'pontaria'], ['fortitude', 'reflexos']], freeSkills: 1, degreeUpgrades: 2,
    proficiencies: 'Armas simples, armas táticas e proteções leves' },
  { id: 'especialista', name: 'Especialista', page: 28, pv: [16, 3], pe: [3, 3], san: [16, 4],
    requiredSkills: [], freeSkills: 7, degreeUpgrades: 5, proficiencies: 'Armas simples e proteções leves' },
  { id: 'ocultista', name: 'Ocultista', page: 32, pv: [12, 2], pe: [4, 4], san: [20, 5],
    requiredSkills: [['ocultismo'], ['vontade']], freeSkills: 3, degreeUpgrades: 3,
    proficiencies: 'Armas simples' },
];

export interface Trail { id: string; classId: ClassId; name: string; page: number; abilities: [string, string, string, string]; requires?: string }
export const TRAIL_NEX = [10, 40, 65, 99];
const tr = (id: string, classId: ClassId, name: string, page: number, abilities: Trail['abilities'], requires?: string): Trail =>
  ({ id, classId, name, page, abilities, requires });
export const TRAILS: Trail[] = [
  tr('aniquilador', 'combatente', 'Aniquilador', 26, ['A Favorita', 'Técnica Secreta', 'Técnica Sublime', 'Máquina de Matar']),
  tr('comandante', 'combatente', 'Comandante de Campo', 26, ['Inspirar Confiança', 'Estrategista', 'Brecha na Guarda', 'Oficial Comandante']),
  tr('guerreiro', 'combatente', 'Guerreiro', 27, ['Técnica Letal', 'Revidar', 'Força Opressora', 'Potência Máxima']),
  tr('operacoes', 'combatente', 'Operações Especiais', 27, ['Iniciativa Aprimorada', 'Ataque Extra', 'Surto de Adrenalina', 'Sempre Alerta']),
  tr('tropa-choque', 'combatente', 'Tropa de Choque', 27, ['Casca Grossa', 'Cai Dentro', 'Duro de Matar', 'Inquebrável']),
  tr('atirador', 'especialista', 'Atirador de Elite', 30, ['Mira de Elite', 'Disparo Letal', 'Disparo Impactante', 'Atirar para Matar']),
  tr('infiltrador', 'especialista', 'Infiltrador', 30, ['Ataque Furtivo', 'Gatuno', 'Assassinar', 'Sombra Fugaz']),
  tr('medico', 'especialista', 'Médico de Campo', 31, ['Paramédico', 'Equipe de Trauma', 'Resgate', 'Reanimação'], 'medicina'),
  tr('negociador', 'especialista', 'Negociador', 31, ['Eloquência', 'Discurso Motivador', 'Eu Conheço um Cara', 'Truque de Mestre']),
  tr('tecnico', 'especialista', 'Técnico', 31, ['Inventário Otimizado', 'Remendão', 'Improvisar', 'Preparado para Tudo']),
  tr('conduite', 'ocultista', 'Conduíte', 34, ['Ampliar Ritual', 'Acelerar Ritual', 'Anular Ritual', 'Canalizar o Medo']),
  tr('flagelador', 'ocultista', 'Flagelador', 34, ['Poder do Flagelo', 'Abraçar a Dor', 'Absorver Agonia', 'Medo Tangível']),
  tr('graduado', 'ocultista', 'Graduado', 35, ['Saber Ampliado', 'Grimório Ritualístico', 'Rituais Eficientes', 'Conhecendo o Medo']),
  tr('intuitivo', 'ocultista', 'Intuitivo', 35, ['Mente Sã', 'Presença Poderosa', 'Inabalável', 'Presença do Medo']),
  tr('lamina', 'ocultista', 'Lâmina Paranormal', 35, ['Lâmina Maldita', 'Gladiador Paranormal', 'Conjuração Marcial', 'Lâmina do Medo']),
];

export interface Power {
  id: string; classId: ClassId; name: string; page: number;
  attributes?: Partial<Record<AttributeKey, number>>;
  /** Cada item é uma exigência; "a|b" = uma das duas treinada. */
  skills?: string[]; nex?: number; power?: string; repeatable?: boolean;
}
type Req = Omit<Power, 'id' | 'classId' | 'name' | 'page'>;
const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const powers = (classId: ClassId, page: number, list: [string, Req?][]): Power[] =>
  list.map(([name, req]) => ({ id: `${classId}.${slug(name)}`, classId, name, page, ...req }));
const shared: [string, Req?][] = [['Transcender', { repeatable: true }], ['Treinamento em Perícia', { repeatable: true }]];
export const POWERS: Power[] = [
  ...powers('combatente', 25, [
    ['Armamento Pesado', { attributes: { for: 2 } }], ['Artista Marcial'], ['Ataque de Oportunidade'],
    ['Combater com Duas Armas', { attributes: { agi: 3 }, skills: ['luta|pontaria'] }],
    ['Combate Defensivo', { attributes: { int: 2 } }],
    ['Golpe Demolidor', { attributes: { for: 2 }, skills: ['luta'] }], ['Golpe Pesado'], ['Incansável'],
    ['Presteza Atlética'], ['Proteção Pesada', { nex: 30 }], ['Reflexos Defensivos', { attributes: { agi: 2 } }],
    ['Saque Rápido', { skills: ['iniciativa'] }], ['Segurar o Gatilho', { nex: 60 }],
    ['Sentido Tático', { attributes: { int: 2 }, skills: ['percepcao', 'tatica'] }],
    ['Tanque de Guerra', { power: 'combatente.protecao-pesada' }], ['Tiro Certeiro', { skills: ['pontaria'] }],
    ['Tiro de Cobertura'], ...shared,
  ]),
  ...powers('especialista', 29, [
    ['Artista Marcial'], ['Balística Avançada'], ['Conhecimento Aplicado', { attributes: { int: 2 } }],
    ['Hacker', { skills: ['tecnologia'] }], ['Mãos Rápidas', { attributes: { agi: 3 }, skills: ['crime'] }],
    ['Mochila de Utilidades'], ['Movimento Tático', { skills: ['atletismo'] }], ['Na Trilha Certa'], ['Nerd'],
    ['Ninja Urbano'], ['Pensamento Ágil'], ['Perito em Explosivos'], ['Primeira Impressão'], ...shared,
  ]),
  ...powers('ocultista', 33, [
    ['Camuflar Ocultismo'], ['Criar Selo'], ['Envolto em Mistério'], ['Especialista em Elemento'],
    ['Ferramentas Paranormais'], ['Fluxo de Poder', { nex: 60 }], ['Guiado pelo Paranormal'],
    ['Identificação Paranormal'], ['Improvisar Componentes'], ['Intuição Paranormal'],
    ['Mestre em Elemento', { nex: 45, power: 'ocultista.especialista-em-elemento' }],
    ['Ritual Potente', { attributes: { int: 2 } }], ['Ritual Predileto'], ['Tatuagem Ritualística'], ...shared,
  ]),
];
