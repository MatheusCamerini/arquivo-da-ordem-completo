import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compute, parseDice, rollTerms, rollTest, testPool } from '../dist/index.js';

const fixed = (...values) => () => values.shift();

test('teste: d20 por ponto de atributo, vale o melhor; atributo 0 vale o pior de 2', () => {
  assert.deepEqual(testPool(3), { dice: 3, takeWorst: false });
  assert.deepEqual(testPool(0), { dice: 2, takeWorst: true });
  assert.deepEqual(testPool(1, -2), { dice: 2, takeWorst: true });
  assert.equal(rollTest(3, 0, 5, fixed(4, 17, 9)).total, 22);
  assert.equal(rollTest(0, 0, 5, fixed(4, 17)).total, 9);
  assert.equal(rollTest(2, 1, 0, fixed(1, 2, 20)).kept, 20);
});

test('expressões de dados', () => {
  assert.equal(rollTerms(parseDice('2d6 + 1d8 - 1'), fixed(3, 4, 5)).total, 11);
  assert.equal(rollTerms(parseDice('d20'), fixed(7)).total, 7);
  for (const bad of ['', 'abc', '2d', 'd1', '999d6', '2d6;drop', '1d6*2']) assert.equal(parseDice(bad), null, bad);
});

test('motosserra: cada 6 rola mais um dado', () => {
  const r = rollTerms(parseDice('2d6'), fixed(6, 2, 6, 1), true);
  assert.deepEqual(r.terms[0].values, [6, 2, 6, 1]);
  assert.equal(r.total, 15);
});

test('ataques trazem penalidade, multiplicador e dados de dano', () => {
  const build = {
    classId: 'ocultista', originId: null, trailId: null, nex: 5,
    attributes: { agi: 1, for: 2, int: 1, pre: 1, vig: 1 },
    skills: {}, powers: [], abilities: [], adjust: { pv: 0, pe: 0, san: 0, defense: 0, movement: 0 },
  };
  const [saw] = compute(build, [{ catalogId: 'motosserra', name: '', quantity: 1, spaces: 2 }]).attacks;
  assert.equal(saw.penalty, -3, 'sem proficiência (−2) e motosserra (−1)');
  assert.equal(saw.explodes, true);
  assert.deepEqual(saw.damageDice, [{ count: 3, faces: 6, flat: 2 }]);
});
