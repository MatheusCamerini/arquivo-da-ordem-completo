import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAttackTest, parseCritical, parseDamage } from '../dist/index.js';

test('dados de ataque escritos à mão', () => {
  assert.deepEqual(parseAttackTest('2d20+5'), { dice: 2, bonus: 5 });
  assert.deepEqual(parseAttackTest('Luta 3d20 + 5 + 2'), { dice: 3, bonus: 7 });
  assert.deepEqual(parseAttackTest('d20-1'), { dice: 1, bonus: -1 });
  assert.deepEqual(parseAttackTest('0d20'), { dice: 0, bonus: 0 });
  for (const bad of ['', '1d8+2', '1d20+2d4', '1d200', '30d20']) assert.equal(parseAttackTest(bad), null, bad);
});

test('dano com tipo e margem de crítico', () => {
  assert.equal(parseDamage('1d8+2 corte').type, 'corte');
  assert.equal(parseDamage('2d6 + 1d4').terms.length, 2);
  for (const bad of ['', 'muito', '1d8+', '1d8 +força']) assert.equal(parseDamage(bad), null, bad);
  assert.deepEqual(parseCritical('19/x3'), { threat: 19, multiplier: 3 });
  assert.deepEqual(parseCritical('x3'), { threat: 20, multiplier: 3 });
  assert.deepEqual(parseCritical('18'), { threat: 18, multiplier: 2 });
  assert.deepEqual(parseCritical(''), { threat: 20, multiplier: 2 });
});
