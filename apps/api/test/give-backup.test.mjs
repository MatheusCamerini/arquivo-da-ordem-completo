// Entrega de itens pelo marcador e backup da campanha.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, origin, register, startServer, url } from './helpers.mjs';

describe('entrega de itens e backup', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, base, stop, pc, threat, map, marker;
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const get = async (user, p) => (await send(user, 'GET', `${base}${p}`)).data;
  const give = (user, body) => send(user, 'POST', `${base}/maps/${map}/markers/${marker}/give`, body);

  before(async () => {
    stop = await startServer();
    [master, player] = [await register('g-mestre'), await register('g-jogador')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Entregas' })).data.id}`;
    const invite = await send(master, 'POST', `${base}/invites`, {});
    await send(player, 'POST', '/api/invites/join', { code: invite.data.code });
    pc = (await send(player, 'POST', `${base}/characters`, { name: 'Ana', kind: 'PC' })).data.id;
    threat = (await send(master, 'POST', `${base}/characters`, { name: 'Vulto', kind: 'THREAT' })).data.id;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const created = await fetch(`${origin}${base}/maps?name=Casa`, {
      method: 'POST', body: png, headers: { origin, cookie: master.cookie, 'content-type': 'image/png' },
    });
    map = (await created.json()).id;
    marker = (await send(master, 'POST', `${base}/maps/${map}/markers`, {
      x: 0, y: 0, title: 'Baú',
      items: [{ name: 'Faca', description: '', released: true, catalogId: 'faca' },
        { name: 'Carta', description: 'Selo de cera.', released: false }],
    })).data.id;
  });
  after(() => stop());

  test('só o mestre entrega, e o item sai do ponto', async () => {
    assert.equal((await give(player, { characterId: pc, index: 0, name: 'Faca' })).status, 403);
    assert.equal((await give(master, { characterId: threat, index: 0, name: 'Faca' })).status, 400);
    assert.equal((await give(master, { characterId: pc, index: 0, name: 'Outra' })).status, 409);
    const before = await get(player, `/characters/${pc}`);
    assert.equal((await give(master, { characterId: pc, index: 0, name: 'Faca' })).status, 204);
    const after = await get(player, `/characters/${pc}`);
    assert.equal(after.version, before.version + 1);
    assert.deepEqual(after.sheet.gear.inventory.map((i) => [i.name, i.catalogId, i.quantity]), [['Faca', 'faca', 1]]);
    assert.deepEqual((await get(master, `/maps/${map}`)).markers[0].items.map((i) => i.name), ['Carta']);
  });

  test('manter no ponto soma a quantidade', async () => {
    for (let i = 0; i < 2; i++) assert.equal((await give(master, { characterId: pc, index: 0, name: 'Carta', take: false })).status, 204);
    const inventory = (await get(master, `/characters/${pc}`)).sheet.gear.inventory;
    assert.deepEqual(inventory.map((i) => [i.name, i.quantity, i.notes]), [['Faca', 1, ''], ['Carta', 2, 'Selo de cera.']]);
    assert.equal((await get(master, `/maps/${map}`)).markers[0].items.length, 1);
  });

  test('backup e espaço: só o mestre, sem e-mails', async () => {
    for (const p of ['/backup', '/storage']) assert.equal((await send(player, 'GET', `${base}${p}`)).status, 403);
    const res = await fetch(`${origin}${base}/backup`, { headers: { cookie: master.cookie } });
    assert.equal(res.status, 200);
    const zip = Buffer.from(await res.arrayBuffer());
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50, 'o ZIP termina inteiro');
    const text = zip.toString('utf8');
    for (const part of ['campanha.json', 'fichas/Ana.json', 'fichas/Vulto.json', 'imagens/mapas/Casa.webp']) assert.ok(text.includes(part), part);
    assert.ok(!text.includes('@teste.local') && !text.includes('passwordHash'));
    const usage = await get(master, '/storage');
    assert.ok(usage.database > usage.maps && usage.maps > 0);
  });
});
