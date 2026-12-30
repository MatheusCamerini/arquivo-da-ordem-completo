// Iniciativa, condições, troca de itens e restauração do backup.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, origin, register, startServer, url } from './helpers.mjs';

describe('iniciativa, itens e restauração', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, other, base, stop, pc, pc2, npc, threat, map, map2;
  const send = (user, method, p, body) => call(method, p, { cookie: user.cookie, body });
  const get = async (user, p) => (await send(user, 'GET', `${base}${p}`)).data;
  const post = (user, p, body) => send(user, 'POST', `${base}${p}`, body ?? {});
  const combat = async (user) => (await get(user, '/combat')).combat;
  const make = async (user, name, kind) => (await post(user, '/characters', { name, kind })).data.id;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const upload = (p, body, type) => fetch(origin + p, { method: 'POST', body, headers: { origin, cookie: master.cookie, 'content-type': type } });

  before(async () => {
    stop = await startServer();
    [master, player, other] = [await register('c-mestre'), await register('c-jogador'), await register('c-outro')];
    base = `/api/campaigns/${(await send(master, 'POST', '/api/campaigns', { name: 'Combate' })).data.id}`;
    const invite = await post(master, '/invites');
    for (const u of [player, other]) await send(u, 'POST', '/api/invites/join', { code: invite.data.code });
    pc = await make(player, 'Ana', 'PC');
    pc2 = await make(other, 'Bia', 'PC');
    npc = await make(master, 'Vulto', 'NPC');
    threat = await make(master, 'Coisa', 'THREAT');
    for (const name of ['Casa', 'Porao']) {
      const res = await upload(`${base}/maps?name=${name}`, png, 'image/png');
      const id = (await res.json()).id;
      if (name === 'Casa') map = id; else map2 = id;
    }
    await post(master, `/maps/${map}/markers`, { x: 0, y: 0, title: 'Porta', portalMapId: map2, npcs: [{ characterId: npc, released: true }] });
    await post(master, `/maps/${map}/tokens`, { characterId: pc, x: 0, y: 0 });
    assert.equal((await upload(`${base}/characters/${pc}/image`, png, 'image/png')).status, 204);
  });
  after(() => stop());

  test('iniciativa: permissões, nomes ocultos, ordem e turnos', async () => {
    assert.equal((await post(player, '/combat', { characterIds: [pc] })).status, 403);
    assert.equal((await post(master, '/combat', { characterIds: [pc, pc2, npc, threat] })).status, 204);
    let seen = await combat(player);
    assert.deepEqual(seen.entries.map((e) => e.name).sort(), ['Ana', 'Bia', 'Desconhecido', 'Desconhecido']);
    assert.ok(seen.entries.every((e) => e.characterId === undefined));
    const mine = seen.entries.find((e) => e.mine);
    const others = seen.entries.find((e) => e.name === 'Bia');
    assert.equal((await post(player, '/combat/roll', { entryId: others.id })).status, 403);
    assert.equal((await post(player, '/combat/roll')).status, 403);
    assert.equal((await post(player, '/combat/roll', { entryId: mine.id })).status, 204);
    assert.equal((await post(player, '/combat/roll', { entryId: mine.id })).status, 403, 'uma vez só');
    assert.equal((await post(master, '/combat/roll')).status, 204);
    const all = await combat(master);
    const totals = all.entries.map((e) => e.total);
    assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
    assert.equal(new Set(all.entries.filter((e) => e.enemy).map((e) => e.total)).size, 1, 'um teste para os inimigos');

    // Ordem controlada: Ana, Bia (surpreendida), inimigos.
    const set = (name, body) => send(master, 'PATCH', `${base}/combat/entries/${all.entries.find((e) => e.name === name).id}`, body);
    await set('Ana', { total: 30 });
    await set('Bia', { total: 25, surprised: true });
    await set('Vulto', { total: 10 });
    await set('Coisa', { total: 5, hidden: true });
    assert.equal((await combat(player)).entries.length, 3);
    assert.equal((await post(player, '/combat/next')).status, 403);
    const turn = async () => { await post(master, '/combat/next'); return combat(master); };
    let state = await turn();
    assert.equal(state.entries.find((e) => e.current).name, 'Ana');
    assert.equal((await post(player, '/combat/next')).status, 204, 'encerra o próprio turno');
    state = await combat(master);
    assert.equal(state.entries.find((e) => e.current).name, 'Vulto', 'surpreendida é pulada na primeira rodada');
    await turn();
    state = await turn();
    assert.equal(state.round, 2);
    assert.equal((await turn()).entries.find((e) => e.current).name, 'Bia');
    assert.equal((await send(master, 'DELETE', `${base}/combat`)).status, 204);
    assert.equal(await combat(player), null);
  });

  test('condições: só na própria ficha, sem mudar a versão', async () => {
    const put = (user, id, conditions) => send(user, 'PUT', `${base}/characters/${id}/conditions`, { conditions });
    const before = await get(player, `/characters/${pc}`);
    assert.equal((await put(player, pc, ['Caído', 'Caído'])).status, 204);
    const after = await get(player, `/characters/${pc}`);
    assert.deepEqual(after.conditions, ['Caído']);
    assert.equal(after.version, before.version);
    assert.equal((await put(player, pc2, ['Cego'])).status, 404);
    assert.deepEqual((await get(player, `/maps/${map}`).then(() => get(master, `/maps/${map}`))).tokens[0].conditions, ['Caído']);
  });

  test('passar itens', async () => {
    const sheet = await get(player, `/characters/${pc}`);
    const inventory = [{ category: 'geral', name: 'Vela', quantity: 3, spaces: 1, notes: '' }];
    await send(player, 'PATCH', `${base}/characters/${pc}`, { version: sheet.version, gear: { ...sheet.sheet.gear, inventory } });
    const targets = await get(player, '/characters/transfer-targets');
    assert.deepEqual(targets.map((t) => Object.keys(t).sort().join()), ['id,name,npc', 'id,name,npc']);
    const give = (user, from, body) => post(user, `/characters/${from}/transfer`, { index: 0, name: 'Vela', quantity: 2, toId: pc2, ...body });
    assert.equal((await give(other, pc, {})).status, 404);
    assert.equal((await give(player, pc, { toId: npc })).status, 400);
    assert.equal((await give(player, pc, { quantity: 4 })).status, 409);
    assert.equal((await give(player, pc, {})).status, 204);
    assert.equal((await get(player, `/characters/${pc}`)).sheet.gear.inventory[0].quantity, 1);
    assert.equal((await get(other, `/characters/${pc2}`)).sheet.gear.inventory[0].quantity, 2);
    assert.equal((await give(player, pc, { quantity: 1 })).status, 204);
    assert.equal((await get(player, `/characters/${pc}`)).sheet.gear.inventory.length, 0);
    assert.equal((await get(other, `/characters/${pc2}`)).sheet.gear.inventory[0].quantity, 3);
  });

  test('destinos: NPC não revelado não aparece para ninguém', async () => {
    const names = async (user) => (await get(user, '/characters/transfer-targets')).map((t) => t.name);
    assert.deepEqual(await names(master), ['Ana', 'Bia']);
    const loose = await make(master, 'Sem dono', 'PC');
    assert.deepEqual(await names(player), ['Ana', 'Bia']);
    const res = await post(player, `/characters/${pc2}/transfer`, { index: 0, name: 'Vela', quantity: 1, toId: loose });
    assert.ok(res.status === 400 || res.status === 404);
    await send(master, 'DELETE', `${base}/characters/${loose}`);
  });

  test('pastas de fichas: só o mestre', async () => {
    const put = (user) => send(user, 'PUT', `${base}/characters/folder`, { ids: [npc, threat], folder: 'Vila' });
    assert.equal((await put(player)).status, 403);
    assert.equal((await put(master)).status, 204);
    assert.equal((await get(master, '/characters')).find((c) => c.id === npc).folder, 'Vila');
    assert.ok((await get(player, '/characters')).every((c) => c.folder === undefined));
    await send(master, 'PUT', `${base}/characters/folder`, { ids: [threat], folder: ' Vila / / Matas ' });
    assert.equal((await get(master, '/characters')).find((c) => c.id === threat).folder, 'Vila/Matas');
    assert.equal((await send(master, 'PUT', `${base}/characters/folder`, { ids: [threat], folder: 'a/b/c/d/e/f' })).status, 400);
  });

  test('versões do mapa: mesmos marcadores, só o mestre troca', async () => {
    const add = (body) => upload(`${base}/maps/${map}/variants?name=Noite`, body, 'image/png');
    const wide = await (await import('sharp')).default({ create: { width: 40, height: 10, channels: 3, background: '#111' } }).png().toBuffer();
    assert.equal((await add(wide)).status, 400, 'formato diferente');
    const { id } = await (await add(png)).json();
    assert.equal((await send(player, 'PUT', `${base}/maps/${map}/variant`, { variantId: id })).status, 403);
    await send(master, 'PATCH', `${base}/maps/${map}`, { visible: true });
    const before = await get(player, `/maps/${map}`);
    assert.equal((await send(master, 'PUT', `${base}/maps/${map}/variant`, { variantId: id })).status, 204);
    const seen = await get(player, `/maps/${map}`);
    assert.ok(seen.version > before.version && seen.variants === undefined && seen.variantId === undefined);
    const mine = await get(master, `/maps/${map}`);
    assert.deepEqual([mine.variantId, mine.variants.map((v) => v.name), mine.markers.length], [id, ['Noite'], 1]);
    const image = await fetch(`${origin}${base}/maps/${map}/image`, { headers: { cookie: player.cookie } });
    assert.equal(image.status, 200);
  });

  test('restaurar o backup cria uma campanha nova igual', async () => {
    assert.equal((await send(master, 'PUT', `${base}/characters/${pc}/token-style`, { color: 'roxo', frame: 'selo' })).status, 204);
    const zip = Buffer.from(await (await fetch(`${origin}${base}/backup`, { headers: { cookie: master.cookie } })).arrayBuffer());
    const bad = await upload('/api/backups/restore', Buffer.from('nada'), 'application/zip');
    assert.equal(bad.status, 400);
    const res = await upload('/api/backups/restore', zip, 'application/zip');
    const result = await res.json();
    assert.equal(res.status, 201, JSON.stringify(result));
    assert.equal(result.name, 'Combate (restaurada)');
    assert.deepEqual([result.characters, result.maps, result.warnings], [4, 2, []]);
    const copy = `/api/campaigns/${result.id}`;
    const list = (await send(master, 'GET', `${copy}/characters`)).data;
    assert.deepEqual(list.map((c) => c.name), ['Ana', 'Bia', 'Vulto', 'Coisa']);
    assert.ok(list[0].portrait && list[0].ownerId && list[0].id !== pc, 'retrato, dono e id novo');
    assert.deepEqual(list[0].conditions, ['Caído']);
    const maps = (await send(master, 'GET', `${copy}/maps`)).data.maps;
    const casa = (await send(master, 'GET', `${copy}/maps/${maps.find((g) => g.name === 'Casa').id}`)).data;
    assert.equal(casa.markers[0].portal.name, 'Porao');
    assert.equal(casa.markers[0].npcs[0].characterId, list[2].id);
    assert.equal(casa.tokens[0].characterId, list[0].id);
    assert.deepEqual([casa.tokens[0].style.color, casa.tokens[0].style.frame], ['roxo', 'selo'], 'aparência do token volta');
    assert.deepEqual(casa.variants.map((v) => v.name), ['Noite']);
    assert.equal(casa.variantId, casa.variants[0].id);
    assert.equal(list[2].folder, 'Vila');
    assert.equal((await send(player, 'GET', `${copy}/characters`)).status, 200, 'jogador conhecido volta');
    assert.equal((await get(master, '/characters')).length, 4, 'a original não muda');
  });
});
