// Portais e tokens: o jogador não descobre nada além do que o mestre mostrou.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { call, connect, origin, register, startServer, url, wait } from './helpers.mjs';

describe('portais e tokens', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, outsider, base, stop, pc, npc, map, other, path;
  const get = (user, p) => call('GET', p, { cookie: user.cookie });
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const view = async (user) => (await get(user, path)).data;
  const upload = async (name) => {
    const body = await sharp({ create: { width: 960, height: 480, channels: 3, background: '#fff' } }).png().toBuffer();
    const res = await fetch(`${origin}${base}/maps?name=${name}`, {
      method: 'POST', headers: { origin, cookie: master.cookie, 'content-type': 'image/png' }, body,
    });
    return (await res.json()).id;
  };

  before(async () => {
    stop = await startServer();
    [master, player, outsider] = [await register('t-mestre'), await register('t-jogador'), await register('t-intruso')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Tokens' })).data.id}`;
    const invite = await send(master, 'POST', `${base}/invites`, {});
    await send(player, 'POST', '/api/invites/join', { code: invite.data.code });
    pc = (await send(player, 'POST', `${base}/characters`, { name: 'Ana', kind: 'PC' })).data.id;
    npc = (await send(master, 'POST', `${base}/characters`, { name: 'Vulto', kind: 'THREAT' })).data.id;
    map = await upload('Casa');
    other = await upload('Porao');
    path = `${base}/maps/${map}`;
    await send(master, 'PATCH', path, { visible: true });
    // Revela só o canto superior esquerdo (cellSize 20: 10 × 10 células = 200 px).
    await send(master, 'POST', `${path}/fog`, { reveal: true, x: 0, y: 0, w: 10, h: 10 });
  });
  after(() => stop());

  test('portal só aparece em ponto descoberto e com o destino mostrado', async () => {
    const marker = { x: 50, y: 50, title: 'Alçapão', status: 'VISIBLE', portalMapId: other };
    assert.equal((await send(master, 'POST', `${path}/markers`, { ...marker, portalMapId: map })).status, 400);
    const made = await send(master, 'POST', `${path}/markers`, marker);
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const seen = async () => (await view(player)).markers[0].portal;
    assert.equal(await seen(), undefined);
    await send(master, 'PATCH', `${path}/markers/${made.data.id}`, { status: 'DISCOVERED' });
    assert.equal(await seen(), undefined, 'destino oculto');
    await send(master, 'PATCH', `${base}/maps/${other}`, { visible: true });
    assert.deepEqual(await seen(), { mapId: other, name: 'Porao' });
    await send(master, 'DELETE', `${base}/maps/${other}`);
    assert.equal(await seen(), undefined);
    assert.equal((await view(player)).markers.length, 1, 'o marcador continua');
  });

  test('tokens: jogador move só o próprio e só até área revelada', async () => {
    const add = (user, body) => send(user, 'POST', `${path}/tokens`, body);
    assert.equal((await add(player, { characterId: pc, x: 10, y: 10 })).status, 403);
    const mine = (await add(master, { characterId: pc, x: 100, y: 100 })).data.id;
    const theirs = (await add(master, { characterId: npc, x: 120, y: 120 })).data.id;
    assert.equal((await add(master, { characterId: pc, x: 1, y: 1 })).status, 409);

    assert.deepEqual((await view(player)).tokens.map((t) => t.name), ['Ana'], 'ameaça começa escondida');
    const move = (user, token, body) => send(user, 'PATCH', `${path}/tokens/${token}`, body);
    assert.equal((await move(player, mine, { x: 150, y: 80 })).status, 204);
    assert.equal((await move(player, mine, { x: 700, y: 300 })).status, 403, 'não entra na névoa');
    assert.equal((await move(player, mine, { hidden: true })).status, 403);
    assert.equal((await move(player, theirs, { x: 10, y: 10 })).status, 404, 'token escondido');
    assert.equal((await move(outsider, mine, { x: 1, y: 1 })).status, 404);

    await move(master, theirs, { hidden: false });
    const shown = (await view(player)).tokens.find((t) => t.id === theirs);
    assert.deepEqual([shown.name, shown.movable, shown.characterId], ['Vulto', false, undefined]);
    assert.equal((await move(player, theirs, { x: 10, y: 10 })).status, 403);
    await move(master, theirs, { x: 700, y: 300 });
    assert.equal((await view(player)).tokens.length, 1, 'na névoa, some');

    await send(master, 'PATCH', base, { settings: { playersMoveTokens: false } });
    assert.equal((await view(player)).tokens[0].movable, false);
    assert.equal((await move(player, mine, { x: 20, y: 20 })).status, 403);
    assert.equal((await send(player, 'DELETE', `${path}/tokens/${mine}`)).status, 403);
    assert.equal((await send(master, 'DELETE', `${path}/tokens/${theirs}`)).status, 204);
  });

  test('aparência: mestre muda qualquer uma, jogador só a do próprio personagem', async () => {
    const style = (user, id, body) => send(user, 'PUT', `${base}/characters/${id}/token-style`, body);
    const plain = (await view(player)).tokens.find((t) => t.name === 'Ana').style;
    assert.deepEqual([plain.size, plain.label], [100, false], 'padrão');
    const look = { color: 'roxo', frame: 'selo', size: 185, art: 'caveira', focus: 'topo', label: true, figure: null, rotation: 90, flip: true };
    assert.equal((await style(player, pc, look)).status, 204);
    const mine = (await view(player)).tokens.find((t) => t.name === 'Ana');
    assert.deepEqual([mine.style, mine.editable], [look, true]);
    // Tamanho antigo, por nome, vira porcentagem; fora da faixa é recusado.
    assert.equal((await style(player, pc, { ...look, size: 'grande' })).status, 204);
    assert.equal((await view(player)).tokens.find((t) => t.name === 'Ana').style.size, 193);
    assert.equal((await style(player, pc, { ...look, size: 900 })).status, 400);
    assert.equal((await style(player, pc, look)).status, 204);
    assert.equal((await style(player, npc, look)).status, 404, 'ficha que o jogador não vê');
    const { version } = (await get(master, `${base}/characters/${npc}`)).data;
    assert.equal((await send(master, 'PATCH', `${base}/characters/${npc}`, { version, revealed: true })).status, 200);
    assert.equal((await style(master, npc, { color: 'preto' })).status, 204);
    assert.equal((await style(player, npc, look)).status, 403);
    assert.equal((await style(outsider, pc, look)).status, 404);
    assert.equal((await style(master, pc, { color: 'url(x)' })).status, 400);
    assert.equal((await view(master)).tokens.find((t) => t.name === 'Ana').style.color, 'roxo');
  });

  test('tempo real: mover token escondido não avisa o jogador', async () => {
    const added = (await send(master, 'POST', `${path}/tokens`, { characterId: npc, x: 30, y: 30 })).data.id;
    const socket = await connect(player.cookie);
    await wait();
    socket.events.length = 0;
    await send(master, 'PATCH', `${path}/tokens/${added}`, { x: 40, y: 40 });
    await wait();
    assert.ok(!socket.events.some(([name]) => name.startsWith('map')), JSON.stringify(socket.events));
    socket.close();
  });
});
