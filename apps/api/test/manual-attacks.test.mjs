// Ataques escritos à mão: rolados no servidor, pela ficha salva.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, register, startServer, url } from './helpers.mjs';

describe('ataques manuais', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, base, stop, pc, threat;
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const attack = { name: 'Garras', test: '3d20+5', damage: '2d6+3 corte', critical: '19/x3', range: '', description: 'Rasga.' };
  const save = async (user, id, attacks) => {
    const sheet = (await send(user, 'GET', `${base}/characters/${id}`)).data;
    const res = await send(user, 'PATCH', `${base}/characters/${id}`, { version: sheet.version, gear: { ...sheet.sheet.gear, attacks } });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    return res.data;
  };
  const roll = (user, id, version, body) => send(user, 'POST', `${base}/characters/${id}/rolls`, { version, ...body });

  before(async () => {
    stop = await startServer();
    [master, player] = [await register('a-mestre'), await register('a-jogador')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Ataques' })).data.id}`;
    const invite = await send(master, 'POST', `${base}/invites`, {});
    await send(player, 'POST', '/api/invites/join', { code: invite.data.code });
    pc = (await send(player, 'POST', `${base}/characters`, { name: 'Ana', kind: 'PC' })).data.id;
    threat = (await send(master, 'POST', `${base}/characters`, { name: 'Vulto', kind: 'THREAT' })).data.id;
  });
  after(() => stop());

  test('ataque e dano usam os dados salvos', async () => {
    const saved = await save(player, pc, [attack]);
    assert.equal(saved.sheet.gear.attacks[0].description, 'Rasga.');
    const hit = (await roll(player, pc, saved.version, { kind: 'manual-attack', index: 0 })).data;
    assert.equal(hit.label, 'Ataque: Garras');
    assert.equal(hit.dice.length, 3);
    assert.equal(hit.total, Math.max(...hit.dice.map((d) => d.value)) + 5);
    const normal = (await roll(player, pc, saved.version, { kind: 'manual-damage', index: 0 })).data;
    assert.equal(normal.dice.length, 2);
    assert.equal(normal.total, normal.dice[0].value + normal.dice[1].value + 3);
    const critical = (await roll(player, pc, saved.version, { kind: 'manual-damage', index: 0, critical: true })).data;
    assert.equal(critical.dice.length, 6, 'x3 multiplica os dados, não o bônus');
    assert.equal(critical.total, critical.dice.reduce((a, d) => a + d.value, 0) + 3);
    assert.equal((await roll(player, pc, saved.version, { kind: 'manual-attack', index: 5 })).status, 400);
  });

  test('ameaça rola ataques manuais; jogador não rola por ela', async () => {
    const saved = await save(master, threat, [attack, { ...attack, test: 'forte', damage: '' }]);
    assert.equal((await roll(master, threat, saved.version, { kind: 'manual-attack', index: 0 })).status, 201);
    assert.equal((await roll(master, threat, saved.version, { kind: 'manual-attack', index: 1 })).status, 400);
    assert.equal((await roll(master, threat, saved.version, { kind: 'manual-damage', index: 1 })).status, 400);
    assert.equal((await roll(player, threat, saved.version, { kind: 'manual-attack', index: 0 })).status, 404);
  });
});
