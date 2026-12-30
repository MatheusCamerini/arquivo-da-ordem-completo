// Mapas e fichas mostrados só para alguns jogadores.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, origin, register, startServer, url } from './helpers.mjs';

describe('acesso por jogador', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, ana, bia, base, stop, anaId, npc, map, other;
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const get = (user, p) => send(user, 'GET', `${base}${p}`);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

  before(async () => {
    stop = await startServer();
    [master, ana, bia] = [await register('a-mestre'), await register('a-ana'), await register('a-bia')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Segredos' })).data.id}`;
    const invite = await send(master, 'POST', `${base}/invites`, {});
    for (const u of [ana, bia]) await send(u, 'POST', '/api/invites/join', { code: invite.data.code });
    const members = (await send(master, 'GET', base)).data.members;
    anaId = members.find((x) => x.name.includes('a-ana')).userId;
    npc = (await send(master, 'POST', `${base}/characters`, { name: 'Vulto', kind: 'NPC' })).data.id;
    for (const name of ['Cripta', 'Praca']) {
      const res = await fetch(`${origin}${base}/maps?name=${name}`, { method: 'POST', body: png, headers: { origin, cookie: master.cookie, 'content-type': 'image/png' } });
      const { id } = await res.json();
      if (name === 'Cripta') map = id; else other = id;
    }
  });
  after(() => stop());

  test('mapa só para um jogador', async () => {
    assert.equal((await send(master, 'PATCH', `${base}/maps/${map}`, { visible: true, onlyFor: [anaId] })).status, 204);
    await send(master, 'PATCH', `${base}/maps/${other}`, { visible: true });
    await send(master, 'POST', `${base}/maps/${other}/markers`, { x: 0, y: 0, title: 'Porta', status: 'DISCOVERED', portalMapId: map });
    await send(master, 'POST', `${base}/maps/${other}/fog`, { reveal: true, all: true });
    assert.equal((await get(ana, `/maps/${map}`)).status, 200);
    assert.equal((await get(bia, `/maps/${map}`)).status, 404);
    assert.equal((await get(bia, `/maps/${map}/image`)).status, 404);
    assert.deepEqual((await get(bia, '/maps')).data.maps.map((g) => g.name), ['Praca']);
    assert.equal((await get(bia, `/maps/${other}`)).data.markers[0].portal, undefined);
    assert.equal((await get(ana, `/maps/${other}`)).data.markers[0].portal.name, 'Cripta');
    assert.equal((await get(ana, `/maps/${map}`)).data.onlyFor, undefined);
    assert.equal((await send(master, 'PATCH', `${base}/maps/${map}`, { onlyFor: ['00000000-0000-4000-8000-000000000000'] })).status, 400);
    assert.equal((await send(ana, 'PATCH', `${base}/maps/${map}`, { onlyFor: [] })).status, 403);
  });

  test('ficha só para um jogador', async () => {
    const sheet = (await get(master, `/characters/${npc}`)).data;
    assert.equal((await send(master, 'PATCH', `${base}/characters/${npc}`, { version: sheet.version, sharedWith: [anaId], publicInfo: 'Um vulto.' })).status, 200);
    const seen = await get(ana, `/characters/${npc}`);
    assert.equal(seen.status, 200);
    assert.deepEqual([seen.data.access, seen.data.publicInfo, seen.data.sheet, seen.data.sharedWith], ['public', 'Um vulto.', undefined, undefined]);
    assert.equal((await get(bia, `/characters/${npc}`)).status, 404);
    assert.deepEqual((await get(bia, '/characters')).data, []);
    assert.equal((await get(ana, '/characters')).data.length, 1);
    const now = (await get(master, `/characters/${npc}`)).data;
    await send(master, 'PATCH', `${base}/characters/${npc}`, { version: now.version, sharedWith: [] });
    assert.equal((await get(ana, `/characters/${npc}`)).status, 404);
  });
});
