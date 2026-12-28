// Retratos e NPCs em marcadores: o jogador só recebe o que o mestre mostrou.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { call, origin, register, startServer, url } from './helpers.mjs';

describe('retratos e NPCs', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, outsider, base, stop, pc, npc, map;
  const get = (user, p) => call('GET', p, { cookie: user.cookie });
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const png = () => sharp({ create: { width: 900, height: 600, channels: 3, background: '#f00' } }).png().toBuffer();
  const upload = async (user, id, file, type = 'image/png') => (await fetch(`${origin}${base}/characters/${id}/image`, {
    method: 'POST', headers: { origin, cookie: user.cookie, 'content-type': type }, body: file,
  })).status;
  const image = (user, src) => fetch(origin + src, { headers: { cookie: user.cookie } });
  const sheet = async (user, id) => (await get(user, `${base}/characters/${id}`)).data;
  const reveal = async (id, revealed) => {
    const res = await send(master, 'PATCH', `${base}/characters/${id}`, { version: (await sheet(master, id)).version, revealed, publicInfo: 'Zelador' });
    assert.equal(res.status, 200, JSON.stringify(res.data));
  };

  before(async () => {
    stop = await startServer();
    [master, player, outsider] = [await register('p-mestre'), await register('p-jogador'), await register('p-intruso')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Retratos' })).data.id}`;
    const invite = await send(master, 'POST', `${base}/invites`, {});
    await send(player, 'POST', '/api/invites/join', { code: invite.data.code });
    pc = (await send(player, 'POST', `${base}/characters`, { name: 'Ana', kind: 'PC' })).data.id;
    npc = (await send(master, 'POST', `${base}/characters`, { name: 'Sr. Bento', kind: 'NPC' })).data.id;
    const res = await fetch(`${origin}${base}/maps?name=Casa`, {
      method: 'POST', headers: { origin, cookie: master.cookie, 'content-type': 'image/png' }, body: await png(),
    });
    map = `${base}/maps/${(await res.json()).id}`;
    await send(master, 'PATCH', map, { visible: true });
    await send(master, 'POST', `${map}/fog`, { reveal: true, all: true });
  });
  after(() => stop());

  test('retrato: dono e mestre enviam; só vê quem vê a ficha', async () => {
    assert.equal(await upload(player, pc, await png()), 204);
    assert.equal(await upload(player, npc, await png()), 404);
    assert.equal(await upload(outsider, pc, await png()), 404);
    assert.equal(await upload(player, pc, Buffer.from('<svg/>'), 'image/svg+xml'), 400);
    assert.equal(await upload(master, npc, await png()), 204);

    const hidden = (await sheet(master, npc)).portrait;
    assert.equal((await image(player, hidden)).status, 404);
    await reveal(npc, true);
    const shown = await image(player, (await sheet(player, npc)).portrait);
    assert.equal(shown.status, 200);
    assert.equal((await sharp(Buffer.from(await shown.arrayBuffer())).metadata()).width, 640);
    await reveal(npc, false);
    assert.equal((await image(player, hidden)).status, 404);
  });

  test('link: só https; remover apaga', async () => {
    const link = `${base}/characters/${pc}/image-link`;
    assert.equal((await send(player, 'PUT', link, { url: 'javascript:alert(1)' })).status, 400);
    assert.equal((await send(player, 'PUT', link, { url: 'http://exemplo.test/a.png' })).status, 400);
    assert.equal((await send(player, 'PUT', link, { url: 'https://exemplo.test/a.png' })).status, 204);
    assert.equal((await sheet(player, pc)).portrait, 'https://exemplo.test/a.png');
    assert.equal((await send(player, 'DELETE', `${base}/characters/${pc}/image`)).status, 204);
    assert.equal((await sheet(player, pc)).portrait, undefined);
  });

  test('NPC no marcador: liberado mostra o nome; o resto só com a ficha revelada', async () => {
    const body = { x: 100, y: 100, title: 'Porão', status: 'DISCOVERED' };
    assert.equal((await send(master, 'POST', `${map}/markers`, { ...body, npcs: [{ characterId: pc }] })).status, 400);
    const made = await send(master, 'POST', `${map}/markers`, { ...body, npcs: [{ characterId: npc, released: false }] });
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const seen = async () => (await get(player, map)).data.markers[0].npcs;
    assert.deepEqual(await seen(), []);
    await send(master, 'PATCH', `${map}/markers/${made.data.id}`, { npcs: [{ characterId: npc, released: true }] });
    assert.deepEqual(await seen(), [{ name: 'Sr. Bento' }]);
    await reveal(npc, true);
    const [open] = await seen();
    assert.equal(open.characterId, npc);
    assert.equal(open.publicInfo, 'Zelador');
    assert.ok(open.portrait);
    await send(master, 'DELETE', `${base}/characters/${npc}`);
    assert.deepEqual(await seen(), []);
  });
});
