import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allows, compute, conform, levelOf, ORIGINS, PARANORMAL, POWERS, RITUALS, SKILLS, TRAILS } from '../dist/index.js';

const build = (over = {}) => ({
  classId: 'especialista', originId: 'investigador', trailId: null, nex: 5,
  attributes: { agi: 2, for: 0, int: 3, pre: 3, vig: 1 }, skills: {}, powers: [],
  adjust: { pv: 0, pe: 0, san: 0, defense: 0, movement: 0 }, ...over,
});

test('tabelas completas e referências válidas', () => {
  assert.equal(SKILLS.length, 28);
  assert.equal(ORIGINS.length, 26);
  assert.equal(TRAILS.length, 15);
  const keys = new Set(SKILLS.map((s) => s.key));
  for (const o of ORIGINS) for (const k of o.skills) assert.ok(keys.has(k), k);
  for (const p of POWERS) for (const req of p.skills ?? []) for (const k of req.split('|')) assert.ok(keys.has(k), k);
});

test('exemplo de criação do livro (especialista, p. 14-28)', () => {
  const d = compute(build());
  assert.deepEqual([d.pvMax, d.peMax, d.sanMax, d.peLimit, d.defense, d.movement], [17, 6, 16, 1, 12, 9]);
  const skill = (k) => d.skills.find((s) => s.key === k);
  assert.deepEqual([skill('atletismo').dice, skill('atletismo').takeWorst], [2, true]);
  assert.equal(skill('ciencias').usable, false);
});

test('progressão por NEX', () => {
  assert.deepEqual([levelOf(5), levelOf(50), levelOf(95), levelOf(99)], [1, 10, 19, 20]);
  const d = compute(build({ classId: 'combatente', nex: 15, attributes: { agi: 2, for: 3, int: 1, pre: 1, vig: 2 } }));
  assert.deepEqual([d.pvMax, d.peMax, d.sanMax, d.peLimit], [34, 9, 18, 3]);
  const o = compute(build({ classId: 'ocultista', nex: 10 }));
  assert.deepEqual([o.pvMax, o.peMax, o.sanMax], [16, 14, 25]);
});

test('origens, trilha e Transcender alteram os máximos', () => {
  assert.equal(compute(build({ originId: 'desgarrado', nex: 10 })).pvMax, 23);
  assert.equal(compute(build({ originId: 'cultista-arrependido' })).sanMax, 8);
  assert.equal(compute(build({ originId: 'universitario', nex: 15 })).peLimit, 4);
  assert.equal(compute(build({ nex: 15, powers: ['especialista.transcender'] })).sanMax, 20);
});

test('avisos de atributos, perícias e pré-requisitos', () => {
  const d = compute(build({ attributes: { agi: 4, for: 1, int: 1, pre: 1, vig: 1 }, powers: ['combatente.golpe-pesado'] }));
  for (const text of ['Soma', 'máximo 3', 'não é desta classe', 'origem treina']) {
    assert.ok(d.warnings.some((w) => w.includes(text)), text);
  }
  const trained = Object.fromEntries(SKILLS.slice(0, 10).map((s) => [s.key, { degree: 1, bonus: 0 }]));
  Object.assign(trained, { investigacao: { degree: 1, bonus: 0 }, percepcao: { degree: 1, bonus: 0 } });
  assert.deepEqual(compute(build({ skills: trained })).violations, []);
});

const item = (catalogId, over = {}) => ({ catalogId, name: '', quantity: 1, spaces: 0, mods: [], ...over });

test('catálogo: tamanho e modificações', async () => {
  const { CATALOG, MODS } = await import('../dist/index.js');
  assert.equal(CATALOG.filter((c) => c.weapon).length, 34);
  assert.equal(new Set(CATALOG.map((c) => c.id)).size, CATALOG.length);
  assert.ok(MODS.every((m) => CATALOG.some((c) => m.fits(c))));
});

test('carga, sobrecarga e proteções (p. 53 e 62)', () => {
  const base = { classId: 'combatente', attributes: { agi: 2, for: 2, int: 1, pre: 1, vig: 2 } };
  const d = compute(build(base), [item('protecao-leve', { equipped: true }), item('escudo', { equipped: true })]);
  assert.deepEqual([d.load.used, d.load.capacity, d.load.max, d.defense], [4, 10, 20, 19]);
  const heavy = compute(build(base), [item('protecao-pesada', { equipped: true }), item('acha', { quantity: 3 })]);
  assert.equal(heavy.load.overloaded, true);
  assert.deepEqual([heavy.defense, heavy.movement, heavy.resistance], [17, 6, 2]);
  assert.equal(heavy.skills.find((s) => s.key === 'furtividade').bonus, -10);
  assert.equal(compute(build({ attributes: { agi: 1, for: 0, int: 1, pre: 1, vig: 1 } })).load.capacity, 2);
});

test('ataques: atributo, modificações e poderes (p. 54-61)', () => {
  const b = build({
    classId: 'combatente', originId: 'militar', attributes: { agi: 3, for: 1, int: 1, pre: 1, vig: 1 },
    skills: { luta: { degree: 1, bonus: 0 }, pontaria: { degree: 1, bonus: 0 } },
  });
  const [katana, pistola, bazuca] = compute(b, [
    item('katana', { mods: ['certeira', 'perigosa'] }), item('pistola', { mods: ['calibre-grosso'] }), item('bazuca'),
  ]).attacks;
  assert.deepEqual([katana.dice, katana.bonus, katana.damage, katana.critical], [3, 7, '1d10+3', '17/x2']);
  assert.deepEqual([pistola.damage, pistola.critical, pistola.range], ['2d12+2', '18/x2', 'Curto']);
  assert.ok(bazuca.notes[0].includes('Sem proficiência'));
});

test('patente e categorias (p. 52)', () => {
  const inv = [item('pistola', { quantity: 3 })];
  const low = compute(build(), inv);
  assert.equal(low.patent.name, 'Recruta');
  assert.ok(low.warnings.some((w) => w.includes('categoria I')));
  assert.equal(compute(build({ prestige: 58 }), inv).patent.name, 'Agente especial');
  const tool = compute(build({ originId: 'engenheiro' }), [item('lanterna-tatica', { discount: true })]);
  assert.equal(tool.items[0].rank, 0);
});

const occultist = (over = {}) => build({
  classId: 'ocultista', originId: 'academico', attributes: { agi: 1, for: 1, int: 2, pre: 2, vig: 1 },
  skills: Object.fromEntries(['ciencias', 'investigacao', 'ocultismo', 'vontade'].map((k) => [k, { degree: 1, bonus: 0 }])), ...over,
});
const keys = (b) => compute(b).violations.map((v) => v.key);

test('catálogo de rituais e poderes paranormais (capítulo 5)', () => {
  const count = [1, 2, 3, 4].map((c) => RITUALS.filter((r) => r.circle === c).length);
  assert.deepEqual(count, [29, 22, 17, 17]);
  assert.equal(new Set(RITUALS.map((r) => r.id)).size, RITUALS.length);
  assert.equal(PARANORMAL.length, 22);
  for (const t of RITUALS.flatMap((r) => r.trail ?? [])) assert.ok(TRAILS.some((x) => x.id === t), t);
});

test('círculos de ritual por NEX (p. 32)', () => {
  const three = ['cicatrizacao', 'luz', 'decadencia'];
  assert.deepEqual(keys(occultist({ rituals: three })), []);
  assert.ok(keys(occultist({ rituals: [...three, 'definhar'] })).includes('ritual-circle-1'));
  assert.ok(keys(occultist({ rituals: ['aprimorar-mente'] })).includes('ritual-circle-2'));
  // NEX 25%: um único avanço já dá 2º círculo, então só um ritual desse círculo.
  const at25 = occultist({ nex: 25 });
  assert.equal(compute(at25).rituals.slots, 7);
  assert.equal(allows(at25, [], { rituals: ['paradoxo'] }), true);
  assert.equal(allows(at25, [], { rituals: ['paradoxo', 'aprimorar-mente'] }), false);
  assert.equal(allows(build(), [], { rituals: ['luz'] }), false);
});

test('Transcender, afinidade e pré-requisitos de elemento (p. 110-116)', () => {
  const b = occultist({ nex: 45, powers: ['ocultista.transcender', 'ocultista.transcender'] });
  assert.equal(allows(b, [], { paranormal: [{ id: 'surto-temporal' }] }), false);
  assert.equal(allows(b, [], { paranormal: [{ id: 'sensitivo' }, { id: 'sensitivo' }] }), false);
  assert.equal(allows(b, [], { paranormal: [{ id: 'sangue-de-ferro' }, { id: 'aprender-ritual', ritual: 'paradoxo' }] }), true);
  const iron = compute({ ...b, paranormal: [{ id: 'sangue-de-ferro' }, { id: 'potencial-aprimorado' }] });
  assert.deepEqual([iron.pvMax - compute(b).pvMax, iron.peMax - compute(b).peMax], [18, 9]);
});

test('ficha restrita: trilha só quando permitida e ajuste automático', () => {
  assert.equal(allows(build(), [], { trailId: 'infiltrador' }), false);
  assert.equal(allows(build({ nex: 10 }), [], { trailId: 'infiltrador' }), true);
  assert.equal(allows(build({ nex: 10 }), [], { trailId: 'medico' }), false);
  const messy = occultist({ skills: {}, trailId: 'conduite', powers: ['combatente.golpe-pesado'], rituals: ['paradoxo'] });
  const { build: fixed } = conform(messy);
  assert.deepEqual(compute(fixed).violations, []);
  assert.deepEqual([fixed.trailId, fixed.powers, fixed.rituals], [null, [], []]);
  for (const k of ['ciencias', 'investigacao', 'ocultismo', 'vontade']) assert.equal(fixed.skills[k].degree, 1);
});
