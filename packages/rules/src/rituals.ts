// Rituais e poderes paranormais do livro base, capítulo 5 (p. 110–143).
// Só nomes, números e resumos curtos com palavras próprias.

export type Element = 'conhecimento' | 'energia' | 'morte' | 'sangue';
export const ELEMENTS: Record<Element | 'medo', string> = {
  conhecimento: 'Conhecimento', energia: 'Energia', morte: 'Morte', sangue: 'Sangue', medo: 'Medo',
};
/** Custo em PE por círculo (tabela 5.2, p. 119). */
export const CIRCLE_COST = [0, 1, 3, 6, 10];

/** Forma avançada: PE a mais, círculo mínimo e se exige afinidade. */
export interface Form { pe: number; circle?: number; affinity?: boolean }
export interface Ritual {
  id: string; name: string; element: Element | 'medo'; circle: number;
  execution: string; range: string; page: number;
  discente?: Form; verdadeiro?: Form;
  /** Só é aprendido pela habilidade de trilha indicada. */
  trail?: string;
}

const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

// "+2" = só custo; "+5c3" = exige 3º círculo; "+5c3a" = também afinidade; "-" = não tem.
const form = (code: string): Form | undefined => {
  const m = /^\+(\d+)(?:c(\d))?(a)?$/.exec(code);
  if (!m) return undefined;
  return { pe: Number(m[1]), ...(m[2] ? { circle: Number(m[2]) } : {}), ...(m[3] ? { affinity: true } : {}) };
};
type Row = [name: string, execution: string, range: string, page: number, discente: string, verdadeiro: string];
const list = (element: Ritual['element'], circle: number, rows: Row[]): Ritual[] =>
  rows.map(([name, execution, range, page, d, v]) => ({
    id: slug(name), name, element, circle, execution, range, page,
    ...(form(d) ? { discente: form(d) } : {}), ...(form(v) ? { verdadeiro: form(v) } : {}),
  }));

const weapon = (element: Element): Ritual => ({
  id: `amaldicoar-arma-${element}`, name: `Amaldiçoar Arma (${ELEMENTS[element]})`, element, circle: 1,
  execution: 'padrão', range: 'toque', page: 124, discente: { pe: 2, circle: 2 }, verdadeiro: { pe: 5, circle: 3, affinity: true },
});

const byTrail = (trail: string, name: string, range: string, page: number): Ritual =>
  ({ id: slug(name), name, element: 'medo', circle: 4, execution: 'padrão', range, page, trail });

const P = 'padrão';
export const RITUALS: Ritual[] = [
  weapon('conhecimento'), weapon('energia'), weapon('morte'), weapon('sangue'),
  ...list('conhecimento', 1, [
    ['Compreensão Paranormal', P, 'toque', 126, '+2c2', '+5c3'], ['Enfeitiçar', P, 'curto', 131, '+2c2', '+5c3'],
    ['Ouvir os Sussurros', 'completa', 'pessoal', 137, '+2c2', '+5c3'], ['Perturbação', P, 'curto', 137, '+2', '+5c3a'],
    ['Tecer Ilusão', P, 'médio', 140, '+2c2', '+5c3'], ['Terceiro Olho', P, 'pessoal', 141, '+2', '+5'],
  ]),
  ...list('energia', 1, [
    ['Amaldiçoar Tecnologia', P, 'toque', 124, '+2c2', '+5c3a'], ['Coincidência Forçada', P, 'curto', 126, '+2c2', '+5c3a'],
    ['Eletrocussão', P, 'curto', 131, '+2', '+5c3'], ['Embaralhar', P, 'pessoal', 131, '+2c2', '+5c3'],
    ['Luz', P, 'curto', 135, '+2c2', '+5c3'], ['Polarização Caótica', P, 'curto', 138, '+2', '+5'],
  ]),
  ...list('morte', 1, [
    ['Cicatrização', P, 'toque', 126, '+2c2', '+9c4a'], ['Consumir Manancial', P, 'pessoal', 127, '+2c2', '+5c3a'],
    ['Decadência', P, 'toque', 129, '+2', '+5c3'], ['Definhar', P, 'curto', 129, '+2c2', '+5c3a'],
    ['Espirais da Perdição', P, 'curto', 132, '+2c2', '+8c3'], ['Nuvem de Cinzas', P, 'curto', 136, '+2c2', '+5c3'],
  ]),
  ...list('sangue', 1, [
    ['Arma Atroz', P, 'toque', 125, '+2c2', '+5c3a'], ['Armadura de Sangue', P, 'pessoal', 125, '+5c3', '+9c4a'],
    ['Corpo Adaptado', P, 'toque', 128, '+2', '+5'], ['Distorcer Aparência', P, 'pessoal', 130, '+2', '+5c3'],
    ['Fortalecimento Sensorial', P, 'pessoal', 133, '+2c2', '+5c4a'], ['Ódio Incontrolável', P, 'toque', 136, '+2', '+5c3a'],
  ]),
  ...list('medo', 1, [['Cinerária', P, 'curto', 126, '+2', '+5']]),

  ...list('conhecimento', 2, [
    ['Aprimorar Mente', P, 'toque', 125, '+3c3', '+7c4a'], ['Detecção de Ameaças', P, 'pessoal', 130, '+3c3', '+5c4'],
    ['Esconder dos Olhos', 'livre', 'pessoal', 132, '+3c3', '+7c4a'], ['Invadir Mente', P, 'médio ou toque', 134, '+3c3', '+7c4'],
    ['Localização', P, 'pessoal', 135, '+3', '+7c4'],
  ]),
  ...list('energia', 2, [
    ['Chamas do Caos', P, 'curto', 126, '+3', '+7c3'], ['Contenção Fantasmagórica', P, 'médio', 127, '+3c3', '+5c3a'],
    ['Dissonância Acústica', P, 'médio', 130, '+1', '+3c3'], ['Sopro do Caos', P, 'médio', 140, '+3', '+9'],
    ['Tela de Ruído', P, 'pessoal', 141, '+3', '+7c4'],
  ]),
  ...list('morte', 2, [
    ['Desacelerar Impacto', 'reação', 'curto', 129, '-', '+3'], ['Eco Espiral', P, 'curto', 131, '+3', '+7c4a'],
    ['Miasma Entrópico', P, 'médio', 136, '+3', '+7c3'], ['Paradoxo', P, 'médio', 137, '+3', '+7c4'],
    ['Velocidade Mortal', P, 'curto', 142, '+3', '+7c4a'],
  ]),
  ...list('sangue', 2, [
    ['Aprimorar Físico', P, 'toque', 125, '+3c3', '+7c4a'], ['Descarnar', P, 'toque', 129, '+3c3', '+7c3a'],
    ['Flagelo de Sangue', P, 'toque', 133, '+3c3', '+7c4a'], ['Hemofagia', P, 'toque', 133, '+3', '+7c4'],
    ['Transfusão Vital', P, 'toque', 142, '+3c3', '+7c4'],
  ]),
  ...list('medo', 2, [
    ['Proteção contra Rituais', P, 'toque', 139, '+3c3', '+6c4'], ['Rejeitar Névoa', P, 'curto', 139, '+2', '+5'],
  ]),

  ...list('conhecimento', 3, [
    ['Alterar Memória', P, 'toque', 124, '-', '+4c4'], ['Contato Paranormal', 'completa', 'pessoal', 127, '+4c4', '+9c4a'],
    ['Mergulho Mental', P, 'toque', 136, '-', '+4c4'], ['Vidência', 'completa', 'ilimitado', 143, '-', '-'],
  ]),
  ...list('energia', 3, [
    ['Convocação Instantânea', P, 'ilimitado', 128, '+4', '+9'], ['Salto Fantasma', P, 'médio', 139, '+2', '+4'],
    ['Transfigurar Água', P, 'longo', 142, '-', '+5'], ['Transfigurar Terra', P, 'longo', 142, '+3', '+7c4'],
  ]),
  ...list('morte', 3, [
    ['Âncora Temporal', P, 'curto', 124, '-', '+4c4'], ['Poeira da Podridão', P, 'médio', 138, '-', '+4'],
    ['Tentáculos de Lodo', P, 'médio', 141, '-', '+5'], ['Zerar Entropia', P, 'curto', 143, '+4c4', '+11c4a'],
  ]),
  ...list('sangue', 3, [
    ['Ferver Sangue', P, 'curto', 132, '-', '+4c4a'], ['Forma Monstruosa', P, 'pessoal', 133, '+3', '+9c4a'],
    ['Purgatório', P, 'curto', 139, '-', '-'], ['Vomitar Pestes', P, 'médio', 143, '+2', '+5'],
  ]),
  ...list('medo', 3, [['Dissipar Ritual', P, 'médio', 130, '-', '-']]),

  ...list('conhecimento', 4, [
    ['Controle Mental', P, 'médio', 128, '+5', '+10a'], ['Inexistir', P, 'toque', 134, '+5', '+10a'],
    ['Possessão', P, 'longo', 138, '-', '-'],
  ]),
  ...list('energia', 4, [
    ['Alterar Destino', 'reação', 'pessoal', 124, '-', '+5'], ['Deflagração de Energia', 'completa', 'pessoal', 129, '-', '+5'],
    ['Teletransporte', P, 'toque', 141, '-', '+5'],
  ]),
  ...list('morte', 4, [
    ['Convocar o Algoz', P, '1,5 m', 128, '-', '-'], ['Distorção Temporal', P, 'pessoal', 130, '-', '-'],
    ['Fim Inevitável', 'completa', 'extremo', 132, '+5a', '+10a'],
  ]),
  ...list('sangue', 4, [
    ['Capturar o Coração', P, 'curto', 125, '-', '-'], ['Invólucro de Carne', P, 'curto', 134, '-', '-'],
    ['Vínculo de Sangue', P, 'curto', 143, '-', '-'],
  ]),
  byTrail('conduite', 'Canalizar o Medo', 'toque', 125), byTrail('graduado', 'Conhecendo o Medo', 'toque', 127),
  byTrail('lamina', 'Lâmina do Medo', 'toque', 135), byTrail('flagelador', 'Medo Tangível', 'pessoal', 135),
  byTrail('intuitivo', 'Presença do Medo', 'pessoal', 139),
];

export interface ParanormalPower {
  id: string; name: string; element: Element | null; page: number;
  /** Quantos outros poderes do mesmo elemento são exigidos. */
  requires?: number;
  summary: string; affinity?: string;
}

const pp = (id: string, name: string, element: Element | null, page: number, summary: string, affinity?: string, requires?: number): ParanormalPower =>
  ({ id, name, element, page, summary, ...(affinity ? { affinity } : {}), ...(requires ? { requires } : {}) });

export const PARANORMAL: ParanormalPower[] = [
  pp('aprender-ritual', 'Aprender Ritual', null, 114, 'Aprende um ritual de 1º círculo (2º a partir de NEX 45%, 3º a partir de 75%), e pode trocar um que já conhece. Pode ser escolhido várias vezes, respeitando o limite de rituais; conta como poder do elemento do ritual.'),
  pp('resistir-elemento', 'Resistir a Elemento', null, 114, 'Escolha Conhecimento, Energia, Morte ou Sangue: resistência 10 contra ele. Conta como poder desse elemento.', 'A resistência passa a 20.'),
  pp('expansao-conhecimento', 'Expansão de Conhecimento', 'conhecimento', 114, 'Aprende um poder de classe que não é da sua, cumprindo os pré-requisitos dele.', 'Aprende um segundo poder de outra classe.', 1),
  pp('percepcao-paranormal', 'Percepção Paranormal', 'conhecimento', 114, 'Em investigação, ao procurar pistas, role de novo um dado com resultado menor que 10 (vale a segunda rolagem, mesmo pior).', 'Pode rolar de novo até dois dados.'),
  pp('precognicao', 'Precognição', 'conhecimento', 114, 'Um sexto sentido avisa do perigo: +2 na Defesa e nos testes de resistência.', 'Imune à condição desprevenido.', 1),
  pp('sensitivo', 'Sensitivo', 'conhecimento', 114, 'Sente emoções e intenções (medo, raiva, malícia): +5 em Diplomacia, Intimidação e Intuição.', 'Em testes opostos com essas perícias, o oponente sofre −O.'),
  pp('visao-do-oculto', 'Visão do Oculto', 'conhecimento', 115, 'Você enxerga pelo Conhecimento: +5 em Percepção e vê no escuro.', 'Ignora camuflagem.'),
  pp('afortunado', 'Afortunado', 'energia', 115, 'Uma vez por rolagem, role de novo um resultado 1 em qualquer dado que não seja d20.', 'Também, uma vez por teste, um 1 no d20.'),
  pp('campo-protetor', 'Campo Protetor', 'energia', 115, 'Ao usar a esquiva, gaste 1 PE para +5 na Defesa.', 'Também +5 em Reflexos; até seu próximo turno, passar em Reflexos que reduziria o dano à metade anula o dano.', 1),
  pp('causalidade-fortuita', 'Causalidade Fortuita', 'energia', 115, 'Em investigação, a DT para procurar pistas cai 5 para você até achar uma.', 'A DT fica sempre 5 menor para você.'),
  pp('golpe-de-sorte', 'Golpe de Sorte', 'energia', 115, 'Seus ataques têm +1 na margem de ameaça.', 'Também +1 no multiplicador de crítico.', 1),
  pp('manipular-entropia', 'Manipular Entropia', 'energia', 115, 'Quando outro ser em alcance curto fizer um teste de perícia, gaste 2 PE para ele rolar de novo um dos dados.', 'Ele rola de novo todos os dados que você escolher.', 1),
  pp('encarar-a-morte', 'Encarar a Morte', 'morte', 115, 'Em cenas de ação, seu limite de PE aumenta em +1 (não muda a DT).', 'Passa a +3 no total.'),
  pp('escapar-da-morte', 'Escapar da Morte', 'morte', 115, 'Uma vez por cena, dano que o levaria a 0 PV o deixa com 1. Não vale para dano massivo.', 'Evita o dano por completo; no dano massivo, fica com 1 PV.', 1),
  pp('potencial-aprimorado', 'Potencial Aprimorado', 'morte', 115, '+1 PE por nível de NEX (retroativo e crescendo a cada avanço).', 'Mais +1 PE por nível de NEX (total +2).'),
  pp('potencial-reaproveitado', 'Potencial Reaproveitado', 'morte', 115, 'Uma vez por rodada, ao passar num teste de resistência, ganhe 2 PE temporários, que acumulam até o fim da cena.', 'Ganha 3 em vez de 2.'),
  pp('surto-temporal', 'Surto Temporal', 'morte', 115, 'Uma vez por cena, no seu turno, gaste 3 PE para uma ação padrão a mais.', 'Passa a ser uma vez por turno.', 2),
  pp('anatomia-insana', 'Anatomia Insana', 'sangue', 116, 'Contra crítico ou ataque furtivo, 50% de chance (par no 1d4) de ignorar o dano extra.', 'Imune aos efeitos de críticos e furtivos.', 2),
  pp('arma-de-sangue', 'Arma de Sangue', 'sangue', 116, 'Ação de movimento e 2 PE: brotam garras, chifres ou lâmina (arma simples, leve, 1d6 de Sangue, não precisa empunhar) até o fim da cena. Uma vez por turno, ao agredir, gaste 1 PE para um ataque extra com ela.', 'A arma vira permanente e causa 1d10.'),
  pp('sangue-de-ferro', 'Sangue de Ferro', 'sangue', 116, '+2 PV por nível de NEX (retroativo e crescendo a cada avanço).', '+5 em Fortitude e imune a venenos e doenças.'),
  pp('sangue-fervente', 'Sangue Fervente', 'sangue', 116, 'Enquanto machucado, +1 em Agilidade ou Força, escolhido a cada ativação.', 'O bônus passa a +2.', 2),
  pp('sangue-vivo', 'Sangue Vivo', 'sangue', 116, 'Na primeira vez machucado em cada cena, ganha cura acelerada 2, sem passar de metade dos PV; acaba no fim da cena ou se deixar de estar machucado.', 'A cura acelerada passa a 5.', 1),
];
