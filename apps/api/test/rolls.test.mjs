// Rolagens: só na própria ficha, e sem entregar fichas alheias pelo histórico.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, connect, register, startServer, url, wait } from './helpers.mjs';

describe('rolagens', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, ana, bia, outsider, campaign, base, stop, anaPc, npc, threat;
  const version = async (user, id) => (await call('GET', `${base}/characters/${id}`, { cookie: user.cookie })).data.version;
  const roll = async (user, id, body) =>
    call('POST', `${base}/characters/${id}/rolls`, { cookie: user.cookie, body: { version: await version(master, id), ...body } });
  const log = async (user) => (await call('GET', `${base}/rolls`, { cookie: user.cookie })).data;

  before(async () => {
    stop = await startServer();
    master = await register('r-mestre');
    ana = await register('r-ana');
    bia = await register('r-bia');
    outsider = await register('r-intruso');
    campaign = (await call('POST', '/api/campaigns', { cookie: master.cookie, body: { name: 'Dados' } })).data;
    base = `/api/campaigns/${campaign.id}`;
    const invite = await call('POST', `${base}/invites`, { cookie: master.cookie, body: {} });
    for (const u of [ana, bia]) {
      await call('POST', '/api/invites/join', { cookie: u.cookie, body: { code: invite.data.code } });
    }
    const create = async (user, body) => (await call('POST', `${base}/characters`, { cookie: user.cookie, body })).data.id;
    anaPc = await create(ana, { name: 'Personagem da Ana' });
    npc = await create(master, { name: 'Segredo', kind: 'NPC' });
    threat = await create(master, { name: 'Criatura', kind: 'THREAT' });
  });
  after(() => stop());

  test('o servidor rola pela ficha salva', async () => {
    const res = await roll(ana, anaPc, { kind: 'attribute', key: 'agi', dice: 2, bonus: 3 });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.dice.length, 3, 'Agilidade 1 + 2 dados');
    assert.equal(res.data.total, Math.max(...res.data.dice.map((d) => d.value)) + 3);
    const custom = await roll(ana, anaPc, { kind: 'custom', expression: '3d6+2' });
    assert.equal(custom.data.total, custom.data.dice.reduce((n, d) => n + d.value, 2));
    assert.equal((await roll(ana, anaPc, { kind: 'custom', expression: '999d999' })).status, 400);
    assert.equal((await roll(ana, anaPc, { kind: 'skill', key: 'ocultismo' })).status, 400, 'só treinada');
    assert.equal((await roll(ana, anaPc, { kind: 'attack', index: 0 })).status, 400, 'sem arma');
    assert.equal((await roll(ana, anaPc, { kind: 'attribute', key: 'agi', version: 999 })).status, 409);
  });

  test('rolagem livre com vantagem e desvantagem', async () => {
    for (const [mode, pick] of [['vantagem', Math.max], ['desvantagem', Math.min]]) {
      const res = await roll(ana, anaPc, { kind: 'custom', expression: '1d20+2', mode });
      assert.equal(res.status, 201, JSON.stringify(res.data));
      assert.equal(res.data.dice.length, 2);
      assert.equal(res.data.total, pick(...res.data.dice.map((d) => d.value)) + 2);
      assert.equal(res.data.dice.filter((d) => d.kept).length, 1);
    }
  });

  test('ataque e dano usam a arma do inventário; crítico multiplica só os dados', async () => {
    const inventory = [{ category: 'arma', catalogId: 'faca', name: '', quantity: 1, spaces: 1, rank: 0, mods: [], equipped: false, favorite: false, discount: false, notes: '' }];
    const patched = await call('PATCH', `${base}/characters/${anaPc}`, {
      cookie: ana.cookie,
      body: { version: await version(ana, anaPc), gear: { resistances: '', protections: '', carryCapacity: 0, attacks: [], inventory } },
    });
    assert.equal(patched.status, 200, JSON.stringify(patched.data));
    assert.equal((await roll(ana, anaPc, { kind: 'attack', index: 0 })).status, 201);
    const normal = await roll(ana, anaPc, { kind: 'damage', index: 0 });
    assert.deepEqual(normal.data.dice.map((d) => d.faces), [4]);
    const crit = await roll(ana, anaPc, { kind: 'damage', index: 0, critical: true, extra: '1d6', bonus: 2 });
    assert.deepEqual(crit.data.dice.map((d) => d.faces), [4, 4, 6], 'faca x2: 2d4; o dado extra não dobra');
    assert.equal(crit.data.total, crit.data.dice.reduce((n, d) => n + d.value, 0) + 1 + 2, 'Força 1 e bônus 2');
  });

  test('jogador só rola na própria ficha', async () => {
    assert.equal((await roll(bia, anaPc, { kind: 'attribute', key: 'agi' })).status, 404);
    assert.equal((await roll(ana, npc, { kind: 'attribute', key: 'agi' })).status, 404);
    assert.equal((await roll(outsider, anaPc, { kind: 'attribute', key: 'agi' })).status, 404);
    assert.equal((await call('GET', `${base}/rolls`, { cookie: outsider.cookie })).status, 404);
    assert.equal((await roll(master, threat, { kind: 'attribute', key: 'agi' })).status, 400);
    assert.equal((await roll(master, threat, { kind: 'custom', expression: '2d8' })).status, 201);
  });

  test('histórico: secretas ficam com o mestre; dados alheios não aparecem', async () => {
    const hidden = await roll(master, npc, { kind: 'attribute', key: 'pre' });
    assert.equal(hidden.data.secret, true, 'rolagem do mestre é secreta por padrão');
    const shown = await roll(master, npc, { kind: 'skill', key: 'percepcao', secret: false });
    const whisper = await roll(ana, anaPc, { kind: 'attribute', key: 'vig', secret: true });

    const seenByBia = await log(bia);
    const ids = seenByBia.map((r) => r.id);
    assert.ok(!ids.includes(hidden.data.id) && !ids.includes(whisper.data.id));
    const open = seenByBia.find((r) => r.id === shown.data.id);
    assert.equal(open.who, 'Mestre', 'não entrega o nome do NPC escondido');
    assert.equal(open.label, 'Rolagem');
    assert.equal(open.dice, undefined);
    const fromAna = seenByBia.find((r) => r.who.startsWith('Personagem da Ana'));
    assert.ok(fromAna && fromAna.dice === undefined && fromAna.detail === undefined);
    assert.ok((await log(ana)).find((r) => r.id === whisper.data.id).dice);
    assert.ok((await log(master)).some((r) => r.id === whisper.data.id));
  });

  test('tempo real: rolagem secreta não avisa os outros jogadores', async () => {
    const [m, a, b] = await Promise.all([master, ana, bia].map((u) => connect(u.cookie)));
    await wait();
    for (const s of [m, a, b]) s.events.length = 0;
    await roll(ana, anaPc, { kind: 'attribute', key: 'int', secret: true });
    await wait();
    const got = (s) => s.events.some(([name]) => name === 'rolls.changed');
    assert.deepEqual([got(m), got(a), got(b)], [true, true, false]);
    for (const s of [m, a, b]) s.close();
  });
});
