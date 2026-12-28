// Consulta rápida: resumos próprios das regras gerais (capítulo 4) e índice do
// que o sistema já conhece. Não reproduz o texto do livro.
import { ATTRIBUTES, CLASSES, ORIGINS, POWERS, SKILLS, TRAIL_NEX, TRAILS } from './data.js';
import { CATALOG, describeItem, KIND_NAMES } from './equipment.js';
import { CIRCLE_COST, ELEMENTS, PARANORMAL, RITUALS } from './rituals.js';
import { summaryOf } from './summaries.js';
import { ritualText } from './ritual-texts.js';

export interface RuleEntry { category: string; title: string; text: string; page?: number }

const r = (category: string, title: string, page: number, text: string): RuleEntry => ({ category, title, text, page });

const CORE: RuleEntry[] = [
  r('Testes', 'Teste de atributo', 75, 'Role 1d20 por ponto do atributo e fique com o melhor. Atributo 0: role 2d20 e fique com o pior. Compare com a DT.'),
  r('Testes', 'Teste de perícia', 75, 'Como o teste de atributo da perícia, somando o bônus dela.'),
  r('Testes', 'Dificuldades (DT)', 75, 'Fácil 5 · média 10 · difícil 15 · muito difícil 20 · formidável 25 · heroica 30 · quase impossível 35.'),
  r('Testes', '20 natural, +O e −O', 76, 'Se o dado escolhido for 20, passa automaticamente. Circunstâncias dão +O (um d20 a mais) ou −O (um d20 a menos).'),
  r('Testes', 'Ajuda', 76, 'Cada ajudante testa contra DT 10; passando, o líder ganha +1, e +1 a cada 10 pontos acima da DT.'),
  r('Testes', 'Escolher 10 ou 20', 76, 'Sem pressão, pode considerar 10 no dado. Sem pressão nem consequência, 20, gastando vinte vezes o tempo (não conta como 20 natural).'),
  r('Testes', 'Testes de resistência', 77, 'Fortitude, Reflexos e Vontade, contra a DT do efeito.'),
  r('Combate', 'Teste de ataque e dano', 82, 'Luta (corpo a corpo) ou Pontaria (à distância) contra a Defesa. No corpo a corpo e no arremesso, some Força ao dano.'),
  r('Combate', 'Acerto crítico', 82, 'Acertar rolando a margem de ameaça ou mais multiplica os dados de dano. Bônus e dados extras não multiplicam.'),
  r('Combate', 'Iniciativa e surpresa', 83, 'Teste no começo do combate; maiores agem primeiro e a ordem se mantém. Surpreendido não age na primeira rodada.'),
  r('Combate', 'Turno e ações', 84, 'Uma ação padrão e uma de movimento, ou duas de movimento, ou uma completa. Ações livres e reações à vontade. A rodada dura uns 6 segundos.'),
  r('Combate', 'Agredir e atirar', 85, 'Corpo a corpo alcança 1,5 m. À distância vai até o dobro do alcance com −5. Atirar em quem está em corpo a corpo: −O.'),
  r('Combate', 'Manobras', 85, 'Teste oposto de Luta: agarrar, derrubar, desarmar, empurrar, quebrar ou atropelar.'),
  r('Combate', 'Fintar e preparar', 86, 'Fintar: Enganação contra Reflexos deixa o alvo desprevenido ao seu próximo ataque. Preparar: guarda uma ação para quando a condição acontecer.'),
  r('Combate', 'Ações de movimento', 87, 'Movimentar-se, levantar, sacar ou guardar item, mexer em item e mirar (anula o −O contra alvo em corpo a corpo; exige treino em Pontaria).'),
  r('Combate', 'Investida e golpe de misericórdia', 87, 'Investida: até o dobro do deslocamento em linha reta, +O no ataque e −5 na Defesa. Misericórdia: crítico automático em alvo indefeso, com chance de morte.'),
  r('Combate', 'Bloqueio, esquiva e contra-ataque', 88, 'Uma reação de defesa por rodada. Bloqueio (treino em Fortitude): RD igual ao bônus. Esquiva (Reflexos): soma o bônus na Defesa. Contra-ataque (Luta): se o inimigo errar.'),
  r('Ferimentos', 'Dano massivo', 88, 'Perder metade ou mais dos PV totais de uma vez, sem cair: Fortitude DT 15, +2 a cada 10 de dano; falhando, vai a 0 PV.'),
  r('Ferimentos', 'Machucado, morrendo e morte', 88, 'Machucado: metade dos PV ou menos. Com 0 PV: inconsciente e morrendo; começar três turnos morrendo na cena mata. Medicina DT 20 estabiliza.'),
  r('Ferimentos', 'Dano não letal', 88, 'Conta para cair inconsciente, não para morrer. Trocar entre letal e não letal dá −5 no ataque.'),
  r('Sanidade', 'Perturbado e enlouquecendo', 88, 'Perturbado: menos da metade da SAN. Com 0: enlouquecendo; três turnos assim na cena tornam o personagem um NPC. Diplomacia DT 20 encerra.'),
  r('Mapa', 'Deslocamento e terreno', 89, 'Padrão 9 m (6 quadrados de 1,5 m). Diagonal e terreno difícil custam o dobro. Sobrecarga: −3 m.'),
  r('Mapa', 'Cobertura e camuflagem', 89, 'Cobertura leve: +5 na Defesa; total: não pode ser alvo. Camuflagem leve: 20% de falha; total: 50%.'),
  r('Mapa', 'Situações de ataque', 89, 'Flanquear ou posição elevada: +O. Invisível: +OO. Caído: −OO para atacar. Ofuscado: −O. Alvo desprevenido ou cego: −5 na Defesa. Alvo caído: −5 contra corpo a corpo, +5 contra distância.'),
];

/** Tudo o que dá para pesquisar, sem as regras criadas pelo mestre. */
export function reference(): RuleEntry[] {
  const entry = (category: string, title: string, page: number, text: string) => ({ category, title, page, text });
  const seen = new Set<string>();
  const powers = POWERS.flatMap((p) => {
    const classes = POWERS.filter((x) => x.name === p.name).map((x) => CLASSES.find((c) => c.id === x.classId)!.name);
    if (seen.has(p.name)) return [];
    seen.add(p.name);
    return [entry('Poderes de classe', p.name, p.page, `${summaryOf(p.name)} (${classes.join(', ')})`)];
  });
  return [
    ...CORE,
    ...SKILLS.map((s) => entry('Perícias', s.name, 41, `${ATTRIBUTES[s.attribute]}${s.trainedOnly ? ' · só treinada' : ''}${s.loadPenalty ? ' · penalidade de carga' : ''}${s.kit ? ' · exige kit' : ''}`)),
    ...ORIGINS.map((o) => entry('Origens', `${o.power} (${o.name})`, o.page, summaryOf(o.power)!)),
    ...powers,
    ...TRAILS.flatMap((t) => t.abilities.map((name, i) => entry('Trilhas', name, t.page, `${t.name}, NEX ${TRAIL_NEX[i]}%: ${summaryOf(name)}`))),
    ...PARANORMAL.map((p) => entry('Poderes paranormais', p.name, p.page, `${p.summary}${p.affinity ? ` Afinidade: ${p.affinity}` : ''}`)),
    ...RITUALS.map((x) => entry('Rituais', x.name, x.page, [`${ELEMENTS[x.element]}, ${x.circle}º círculo · ${CIRCLE_COST[x.circle]} PE · execução ${x.execution} · alcance ${x.range}.`,
      ritualText(x.id)!.header + '.', ritualText(x.id)!.effect,
      ritualText(x.id)!.discente && `Discente: ${ritualText(x.id)!.discente}`,
      ritualText(x.id)!.verdadeiro && `Verdadeiro: ${ritualText(x.id)!.verdadeiro}`].filter(Boolean).join(' '))),
    ...CATALOG.map((i) => ({ category: 'Itens', title: i.name, text: `${KIND_NAMES[i.kind]} · ${describeItem(i)}` })),
  ];
}
