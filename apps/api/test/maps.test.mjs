// Testes de integração dos mapas: permissões, névoa aplicada no servidor e marcadores.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { call, connect, origin, register, startServer, url, wait } from './helpers.mjs';

describe('mapas', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, outsider, base, stop, id, path;
  const get = (user, p) => call('GET', p, { cookie: user.cookie });
  const post = (user, p, body) => call('POST', p, { cookie: user.cookie, body });
  const patch = (user, p, body) => call('PATCH', p, { cookie: user.cookie, body });
  const upload = async (user, file, type = 'image/png', name = 'Casarão') => {
    const res = await fetch(`${origin}${base}/maps?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { origin, cookie: user.cookie, 'content-type': type },
      body: file,
    });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  /** Devolve a cor de um ponto da imagem entregue a um usuário. */
  const pixel = async (user, x, y) => {
    const res = await fetch(`${origin}${path}/image`, { headers: { cookie: user.cookie } });
    assert.equal(res.status, 200);
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).raw().toBuffer({ resolveWithObject: true });
    return [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  };
  const white = () => sharp({ create: { width: 960, height: 480, channels: 3, background: '#fff' } }).png().toBuffer();

  before(async () => {
    stop = await startServer();
    master = await register('m-mestre');
    player = await register('m-jogador');
    outsider = await register('m-intruso');
    const campaign = (await post(master, '/api/campaigns', { name: 'Mapas' })).data;
    base = `/api/campaigns/${campaign.id}`;
    const invite = await post(master, `${base}/invites`, {});
    await post(player, '/api/invites/join', { code: invite.data.code });
  });
  after(() => stop());

  test('envio: só o mestre, e só imagens de verdade', async () => {
    assert.equal((await upload(player, await white())).status, 403);
    assert.equal((await upload(outsider, await white())).status, 404);
    assert.equal((await upload(master, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml')).status, 400);
    assert.equal((await upload(master, Buffer.from('não é imagem'))).status, 400);
    assert.equal((await upload(master, Buffer.alloc(16 * 1024 * 1024))).status, 413);
    const ok = await upload(master, await white());
    assert.equal(ok.status, 201, JSON.stringify(ok.data));
    id = ok.data.id;
    path = `${base}/maps/${id}`;
  });

  test('mapa oculto não existe para o jogador', async () => {
    assert.deepEqual((await get(player, `${base}/maps`)).data, { folders: [], maps: [] });
    assert.equal((await get(player, path)).status, 404);
    assert.equal((await get(player, `${path}/image`)).status, 404);
    assert.equal((await get(outsider, `${path}/image`)).status, 404);
  });

  test('névoa: a área escondida sai preta do servidor', async () => {
    await patch(master, path, { visible: true });
    assert.deepEqual(await pixel(player, 5, 5), [0, 0, 0]);
    assert.ok((await pixel(master, 5, 5))[0] > 250);
    const map = (await get(master, path)).data;
    assert.deepEqual([map.cellSize, map.cols, map.rows, map.fog.length], [20, 48, 24, 1152]);
    assert.equal((await post(master, `${path}/fog`, { reveal: true, x: 0, y: 0, w: 10, h: 10 })).status, 204);
    assert.ok((await pixel(player, 100, 100))[0] > 250);
    assert.ok((await pixel(player, 700, 300))[0] < 6);
    await post(master, `${path}/fog`, { reveal: false, all: true });
    assert.ok((await pixel(player, 100, 100))[0] < 6, 'esconder de novo atualiza a imagem');
    assert.equal((await post(player, `${path}/fog`, { reveal: true, all: true })).status, 403);
    assert.equal((await get(player, path)).data.fog, undefined);
  });

  test('marcadores: o jogador só recebe o que foi liberado e revelado', async () => {
    const items = [
      { name: 'Chave', description: 'Enferrujada', released: true },
      { name: 'Carta', description: 'Fundo falso', released: false },
      { name: 'Pistola', description: 'Na gaveta', released: false, catalogId: 'pistola' },
    ];
    const marker = (await post(master, `${path}/markers`, { x: 100, y: 100, title: 'Armário', publicText: 'Aberto.', secretText: 'Armadilha!', items })).data;
    const mine = (await get(master, path)).data.markers.find((m) => m.id === marker.id);
    assert.deepEqual(mine.items.map((i) => i.catalogId), [null, null, 'pistola']);
    const seen = async () => (await get(player, path)).data.markers;
    await post(master, `${path}/fog`, { reveal: true, all: true });
    assert.deepEqual(await seen(), [], 'escondido');
    await patch(master, `${path}/markers/${marker.id}`, { status: 'VISIBLE' });
    assert.deepEqual(await seen(), [{ id: marker.id, x: 100, y: 100, title: 'Armário', status: 'VISIBLE' }]);
    await patch(master, `${path}/markers/${marker.id}`, { status: 'DISCOVERED' });
    const [found] = await seen();
    assert.equal(found.publicText, 'Aberto.');
    assert.deepEqual(found.items, [{ name: 'Chave', description: 'Enferrujada' }]);
    assert.ok(!JSON.stringify(found).includes('Armadilha') && !JSON.stringify(found).includes('Carta'));
    await post(master, `${path}/fog`, { reveal: false, all: true });
    assert.deepEqual(await seen(), [], 'sob a névoa');
    assert.equal((await patch(player, `${path}/markers/${marker.id}`, { status: 'HIDDEN' })).status, 403);
    assert.equal((await post(master, `${path}/markers`, { x: 5000, y: 1, title: 'fora' })).status, 400);
  });

  test('outra campanha não alcança o mapa trocando o id', async () => {
    const own = (await post(outsider, '/api/campaigns', { name: 'Minha' })).data;
    const forged = `/api/campaigns/${own.id}/maps/${id}`;
    assert.equal((await get(outsider, forged)).status, 404);
    assert.equal((await get(outsider, `${forged}/image`)).status, 404);
    assert.equal((await post(outsider, `${forged}/fog`, { reveal: true, all: true })).status, 404);
    const folder = (await post(outsider, `/api/campaigns/${own.id}/map-folders`, { name: 'Dele' })).data;
    assert.equal((await patch(master, path, { folderId: folder.id })).status, 400);
    assert.equal((await call('DELETE', `${base}/map-folders/${folder.id}`, { cookie: master.cookie })).status, 404);
  });

  test('pastas e tempo real', async () => {
    const folder = (await post(master, `${base}/map-folders`, { name: 'Capítulo 1' })).data;
    await patch(master, path, { folderId: folder.id, visible: false });
    assert.equal((await get(master, `${base}/maps`)).data.maps[0].folderId, folder.id);
    const socket = await connect(player.cookie);
    await wait();
    socket.events.length = 0;
    await post(master, `${path}/fog`, { reveal: true, all: true });
    await wait();
    assert.equal(socket.events.filter(([n]) => n === 'map.changed').length, 0, 'mapa oculto não avisa jogadores');
    await patch(master, path, { visible: true });
    await wait();
    assert.equal(socket.events.filter(([n]) => n === 'map.changed').length, 1);
    socket.close();
    await call('DELETE', `${base}/map-folders/${folder.id}`, { cookie: master.cookie });
    assert.equal((await get(master, `${base}/maps`)).data.maps[0].folderId, null);
    assert.equal((await call('DELETE', path, { cookie: master.cookie })).status, 204);
    assert.equal((await get(master, path)).status, 404);
  });
});
