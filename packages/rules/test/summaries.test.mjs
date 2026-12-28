import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORIGINS, POWERS, summaryOf, TRAILS } from '../dist/index.js';

test('todo poder de origem, de classe e de trilha tem resumo', () => {
  const names = [...ORIGINS.map((o) => o.power), ...POWERS.map((p) => p.name), ...TRAILS.flatMap((t) => t.abilities),
    'Ataque Especial (2 PE, +5)', 'Perito (2 PE, +1d6)', 'Eclético', 'Engenhosidade (veterano)', 'Escolhido pelo Outro Lado (até 1º círculo)'];
  assert.deepEqual(names.filter((n) => !summaryOf(n)), []);
});

test('a consulta junta regras e índice, sem entrada vazia', async () => {
  const { reference } = await import('../dist/index.js');
  const all = reference();
  assert.ok(all.length > 300, String(all.length));
  assert.deepEqual(all.filter((e) => !e.title || !e.text || e.text.includes('undefined')), []);
});

test('todo ritual tem descrição, com as mesmas formas avançadas da lista', async () => {
  const { RITUALS, ritualText } = await import('../dist/index.js');
  for (const r of RITUALS) {
    const text = ritualText(r.id);
    assert.ok(text?.effect && text.header, r.id);
    assert.equal(!!text.discente, !!r.discente, `discente de ${r.id}`);
    assert.equal(!!text.verdadeiro, !!r.verdadeiro, `verdadeiro de ${r.id}`);
  }
});
