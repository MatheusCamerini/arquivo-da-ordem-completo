/**
 * Condições citadas nos capítulos 1 a 5. Só há texto onde o capítulo explica o efeito;
 * as demais ficam com o nome, para a mesa conferir no livro. Nada é aplicado sozinho.
 */
export const CONDITIONS: { name: string; note?: string }[] = [
  { name: 'Machucado', note: 'Metade dos PV ou menos. Sozinha não penaliza (p. 88).' },
  { name: 'Morrendo', note: 'A 0 PV. Três turnos iniciados assim na mesma cena: morte. Medicina DT 20 encerra (p. 88).' },
  { name: 'Inconsciente', note: 'Encerra ao curar pelo menos 1 PV (p. 88).' },
  { name: 'Perturbado', note: 'Menos da metade da Sanidade (p. 88).' },
  { name: 'Enlouquecendo', note: 'A 0 de Sanidade. Três turnos iniciados assim na mesma cena: insano. Diplomacia DT 20 encerra (p. 88).' },
  { name: 'Surpreendido', note: 'Só age a partir da segunda rodada (p. 83).' },
  { name: 'Desprevenido', note: '–5 na Defesa (p. 89).' },
  { name: 'Agarrado', note: 'Desprevenido e imóvel, –O nos ataques, só armas leves. Solta-se com ação padrão e teste oposto (p. 85).' },
  { name: 'Caído', note: '–OO para atacar. –5 na Defesa contra corpo a corpo, +5 contra distância (p. 89).' },
  { name: 'Ofuscado', note: '–O para atacar (p. 89).' },
  { name: 'Cego', note: '–5 na Defesa (p. 89).' },
  { name: 'Abalado' }, { name: 'Apavorado' }, { name: 'Atordoado' }, { name: 'Enjoado' },
  { name: 'Fatigado' }, { name: 'Imóvel' }, { name: 'Vulnerável' },
];
