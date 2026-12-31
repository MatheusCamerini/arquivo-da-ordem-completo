// Documentos presos a itens e figura própria do token: o jogador só alcança o que é dele ou já descobriu.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import sharp from 'sharp';
import { call, origin, register, startServer, url } from './helpers.mjs';

describe('documentos e figura do token', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, other, base, stop, pc, npc, map, marker, doc, secret, png;
  const get = async (user, p) => (await call('GET', p, { cookie: user.cookie }));
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const raw = (user, p, body, type) => fetch(`${origin}${p}`, { method: 'POST', headers: { origin, cookie: user.cookie, 'content-type': type }, body });
  const binary = (user, p) => fetch(`${origin}${p}`, { headers: { cookie: user.cookie } });
  const sheet = async (user, id) => (await get(user, `${base}/characters/${id}`)).data;

  before(async () => {
    stop = await startServer();
    [master, player, other] = [await register('d-mestre'), await register('d-jogador'), await register('d-outro')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Papéis' })).data.id}`;
    for (const user of [player, other]) {
      const invite = await send(master, 'POST', `${base}/invites`, {});
      await send(user, 'POST', '/api/invites/join', { code: invite.data.code });
    }
    pc = (await send(player, 'POST', `${base}/characters`, { name: 'Ana', kind: 'PC' })).data.id;
    npc = (await send(master, 'POST', `${base}/characters`, { name: 'Vulto', kind: 'THREAT' })).data.id;
    png = await sharp({ create: { width: 200, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg width="40" height="80"><ellipse cx="20" cy="40" rx="20" ry="40" fill="#f00"/></svg>'), left: 20, top: 10 }])
      .png().toBuffer();
    map = (await (await raw(master, `${base}/maps?name=Casa`, png, 'image/png')).json()).id;
    await send(master, 'PATCH', `${base}/maps/${map}`, { visible: true });
  });
  after(() => stop());

  test('só o mestre escreve; arquivo conferido', async () => {
    assert.equal((await send(player, 'POST', `${base}/documents`, { title: 'x' })).status, 403);
    doc = (await send(master, 'POST', `${base}/documents`, { title: 'Carta', body: 'Fujam.' })).data.id;
    secret = (await send(master, 'POST', `${base}/documents`, { title: 'Segredo' })).data.id;
    assert.equal((await raw(master, `${base}/documents/${doc}/file`, Buffer.from('<script>'), 'text/html')).status, 400);
    assert.equal((await raw(master, `${base}/documents/${doc}/file`, Buffer.from('%PDF-1.4 teste'), 'application/pdf')).status, 204);
    assert.equal((await raw(player, `${base}/documents/${doc}/file`, png, 'image/png')).status, 403);
    assert.equal((await get(player, `${base}/documents`)).status, 403);
  });

  test('item liberado em ponto descoberto, depois no inventário', async () => {
    const item = { name: 'Envelope', description: '', released: false, docId: doc };
    marker = (await send(master, 'POST', `${base}/maps/${map}/markers`, { x: 10, y: 10, title: 'Mesa', status: 'DISCOVERED', items: [item] })).data.id;
    await send(master, 'POST', `${base}/maps/${map}/fog`, { reveal: true, all: true });
    assert.equal((await get(player, `${base}/documents/${doc}`)).status, 404, 'item não liberado');
    await send(master, 'PATCH', `${base}/maps/${map}/markers/${marker}`, { items: [{ ...item, released: true }] });
    assert.equal((await get(player, `${base}/documents/${doc}`)).data.body, 'Fujam.');
    const file = await binary(player, `${base}/documents/${doc}/file`);
    assert.equal(file.headers.get('content-type'), 'application/pdf');

    assert.equal((await send(master, 'POST', `${base}/maps/${map}/markers/${marker}/give`, { characterId: pc, index: 0, name: 'Envelope', take: true })).status, 204);
    assert.equal((await get(player, `${base}/documents/${doc}`)).status, 200, 'agora pelo inventário');
    assert.equal((await get(other, `${base}/documents/${doc}`)).status, 404);
  });

  test('jogador não consegue apontar um item para outro documento', async () => {
    const mine = await sheet(player, pc);
    const gear = mine.sheet.gear;
    assert.equal(gear.inventory[0].docId, doc);
    const forged = { ...gear, inventory: [{ ...gear.inventory[0], docId: secret }] };
    assert.equal((await send(player, 'PATCH', `${base}/characters/${pc}`, { version: mine.version, gear: forged })).status, 403);
    const imported = await send(player, 'POST', `${base}/characters/import`, {
      format: 'arquivo-da-ordem/ficha', version: 1, name: 'Cópia', kind: 'PC', sheet: { ...mine.sheet, gear: forged },
    });
    assert.equal(imported.status, 201, JSON.stringify(imported.data));
    assert.equal((await get(player, `${base}/documents/${secret}`)).status, 404);
  });

  test('figura do token: transparência mantida, visível só com o token', async () => {
    const add = async (characterId) => (await send(master, 'POST', `${base}/maps/${map}/tokens`, { characterId, x: 20, y: 20 })).data.id;
    const mine = await add(pc);
    const theirs = await add(npc);
    assert.equal((await raw(player, `${base}/characters/${npc}/token-image`, png, 'image/png')).status, 404);
    assert.equal((await raw(player, `${base}/characters/${pc}/token-image`, png, 'image/png')).status, 204);
    assert.equal((await raw(master, `${base}/characters/${npc}/token-image`, png, 'image/png')).status, 204);
    const tokens = (await get(player, `${base}/maps/${map}`)).data.tokens;
    assert.deepEqual(tokens.map((t) => [t.name, t.style.art]), [['Ana', 'figura']]);
    const image = Buffer.from(await (await binary(player, tokens[0].figure)).arrayBuffer());
    const meta = await sharp(image).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [40, 80, true], 'aparada e transparente');
    assert.equal((await binary(player, `${base}/maps/${map}/tokens/${theirs}/image`)).status, 404, 'token escondido');
    assert.equal((await binary(other, `${base}/maps/${map}/tokens/${mine}/image`)).status, 200, 'quem vê o token vê a figura');
  });

  test('versões da figura: só a que está em uso aparece para os outros', async () => {
    const mine = async (user) => (await get(user, `${base}/maps/${map}`)).data.tokens.find((t) => t.name === 'Ana');
    const first = (await mine(player)).style.figure;
    assert.equal((await raw(player, `${base}/characters/${pc}/token-image?name=Ferida`, png, 'image/png')).status, 204);
    const seen = await mine(player);
    assert.deepEqual(seen.figures.map((f) => f.name), ['', 'Ferida']);
    const second = seen.style.figure;
    assert.notEqual(second, first);
    const outsider = await mine(other);
    assert.equal(outsider.figures, undefined);
    assert.equal((await binary(other, outsider.figure)).status, 200);
    assert.equal((await binary(other, outsider.figure.replace(second, first))).status, 404, 'versão que não está em uso');
    assert.equal((await send(player, 'PUT', `${base}/characters/${pc}/token-style`, { ...seen.style, figure: first })).status, 204);
    assert.equal((await mine(other)).style.figure, first);
    const theirs = (await get(master, `${base}/maps/${map}`)).data.tokens.find((t) => t.name === 'Vulto').style.figure;
    assert.equal((await send(player, 'PUT', `${base}/characters/${pc}/token-style`, { ...seen.style, figure: theirs })).status, 400);
    assert.equal((await send(player, 'DELETE', `${base}/characters/${npc}/token-image/${theirs}`)).status, 404);
    assert.equal((await send(player, 'DELETE', `${base}/characters/${pc}/token-image/${first}`)).status, 204);
    const after = await mine(player);
    assert.deepEqual([after.style.art, after.figures.map((f) => f.name)], ['retrato', ['Ferida']]);
    assert.equal((await mine(other)).figure, undefined);
    await send(player, 'PUT', `${base}/characters/${pc}/token-style`, { ...after.style, art: 'figura' });
  });

  test('por padrão o token é a foto da ficha, só onde o token aparece', async () => {
    const add = await send(master, 'POST', `${base}/characters`, { name: 'Retratado', kind: 'NPC' });
    const id = add.data.id;
    assert.equal((await raw(master, `${base}/characters/${id}/image`, png, 'image/png')).status < 300, true);
    const token = (await send(master, 'POST', `${base}/maps/${map}/tokens`, { characterId: id, x: 30, y: 30 })).data.id;
    const find = async (user) => (await get(user, `${base}/maps/${map}`)).data.tokens.find((t) => t.id === token);
    assert.equal(await find(other), undefined, 'token escondido');
    assert.equal((await binary(other, `${base}/maps/${map}/tokens/${token}/image`)).status, 404);
    await send(master, 'PATCH', `${base}/maps/${map}/tokens/${token}`, { hidden: false });
    const seen = await find(other);
    assert.equal(seen.characterId, undefined, 'a ficha continua fechada');
    const meta = await sharp(Buffer.from(await (await binary(other, seen.sheetFigure)).arrayBuffer())).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [40, 80, true]);
    assert.equal((await binary(other, `${base}/characters/${id}/image`)).status, 404);
    await send(master, 'PUT', `${base}/characters/${id}/token-style`, { frame: 'ferro' });
    assert.equal((await find(other)).sheetFigure, undefined, 'com moldura volta a regra da ficha');
    assert.equal((await binary(other, `${base}/maps/${map}/tokens/${token}/image`)).status, 404);
    await send(master, 'DELETE', `${base}/maps/${map}/tokens/${token}`);
    await send(master, 'DELETE', `${base}/characters/${id}`);
  });

  test('backup leva documentos e figuras, com os vínculos', async () => {
    const zip = Buffer.from(await (await binary(master, `${base}/backup`)).arrayBuffer());
    const res = await raw(master, '/api/backups/restore', zip, 'application/zip');
    const result = await res.json();
    assert.equal(res.status, 201, JSON.stringify(result));
    assert.deepEqual(result.warnings.filter((w) => !w.includes('era de')), []);
    const copy = `/api/campaigns/${result.id}`;
    const docs = (await get(master, `${copy}/documents`)).data;
    assert.deepEqual(docs.map((d) => d.title), ['Carta', 'Segredo']);
    assert.notEqual(docs[0].id, doc);
    assert.equal((await binary(master, `${copy}/documents/${docs[0].id}/file`)).status, 200);
    const list = (await get(master, `${copy}/characters`)).data;
    const ana = (await get(master, `${copy}/characters/${list.find((c) => c.name === 'Ana').id}`)).data;
    assert.equal(ana.sheet.gear.inventory[0].docId, docs[0].id);
    const maps = (await get(master, `${copy}/maps`)).data.maps;
    const tokens = (await get(master, `${copy}/maps/${maps[0].id}`)).data.tokens;
    assert.ok(tokens.every((t) => t.figure));
    assert.deepEqual(tokens.find((t) => t.name === 'Ana').figures.map((f) => f.name), ['Ferida']);
  });
});
