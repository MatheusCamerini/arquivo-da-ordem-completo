import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { call, register, startServer, url } from './helpers.mjs';

describe('regras da mesa e importação', { skip: url ? false : 'defina TEST_DATABASE_URL' }, () => {
  let stop, master, player, outsider, base;
  before(async () => {
    stop = await startServer();
    [master, player, outsider] = await Promise.all(['mestre-r', 'jogador-r', 'fora-r'].map(register));
    const campaign = await call('POST', '/api/campaigns', { cookie: master.cookie, body: { name: 'Regras' } });
    base = `/api/campaigns/${campaign.data.id}`;
    const invite = await call('POST', `${base}/invites`, { cookie: master.cookie, body: {} });
    const joined = await call('POST', '/api/invites/join', { cookie: player.cookie, body: { code: invite.data.code } });
    assert.ok(joined.status < 300, JSON.stringify(joined.data));
  });
  after(() => stop?.());

  it('jogador só recebe as regras visíveis e não altera nenhuma', async () => {
    const make = (title, visible) => call('POST', `${base}/rules`, { cookie: master.cookie, body: { title, body: 'texto', visible } });
    const open = await make('Aberta', true);
    const secret = await make('Segredo', false);
    assert.equal(secret.status, 201);

    const seen = await call('GET', `${base}/rules`, { cookie: player.cookie });
    assert.deepEqual(seen.data.map((r) => r.title), ['Aberta']);
    assert.equal((await call('GET', `${base}/rules`, { cookie: master.cookie })).data.length, 2);
    assert.equal((await call('GET', `${base}/rules`, { cookie: outsider.cookie })).status, 404);

    const body = { title: 'x', body: 'y', visible: true };
    for (const [method, path] of [['POST', 'rules'], ['PUT', `rules/${open.data.id}`], ['DELETE', `rules/${secret.data.id}`]]) {
      assert.equal((await call(method, `${base}/${path}`, { cookie: player.cookie, body })).status, 403, method);
    }
    assert.equal((await call('PUT', `${base}/rules/${secret.data.id}`, { cookie: master.cookie, body })).status, 204);
    assert.equal((await call('GET', `${base}/rules`, { cookie: player.cookie })).data.length, 2);
    assert.equal((await call('DELETE', `${base}/rules/${secret.data.id}`, { cookie: master.cookie })).status, 204);
  });

  it('a ficha exportada volta com o mesmo conteúdo, sem burlar o modo restrito', async () => {
    const made = await call('POST', `${base}/characters`, { cookie: player.cookie, body: { name: 'Ana', kind: 'PC' } });
    const original = (await call('GET', `${base}/characters/${made.data.id}`, { cookie: player.cookie })).data;
    original.sheet.profile.history = 'Nasceu na ilha';
    original.sheet.profile.abilityNotes = { Perito: 'uso em Tecnologia' };
    const file = { format: 'arquivo-da-ordem/ficha', version: 1, name: 'Ana', kind: 'PC', vitals: original.vitals, sheet: original.sheet };
    const load = (cookie, body) => call('POST', `${base}/characters/import`, { cookie, body });

    const copy = await load(player.cookie, file);
    assert.equal(copy.status, 201, JSON.stringify(copy.data));
    const read = (await call('GET', `${base}/characters/${copy.data.id}`, { cookie: player.cookie })).data;
    assert.equal(read.sheet.profile.history, 'Nasceu na ilha');
    assert.deepEqual(read.sheet.profile.abilityNotes, { Perito: 'uso em Tecnologia' });
    assert.equal(read.inCreation, true);

    const cheat = structuredClone(file);
    Object.assign(cheat.sheet.build, { free: true, prestige: 200 });
    cheat.sheet.build.adjust.pv = 50;
    const fixed = await load(player.cookie, cheat);
    assert.equal(fixed.status, 201, JSON.stringify(fixed.data));
    const sheet = (await call('GET', `${base}/characters/${fixed.data.id}`, { cookie: player.cookie })).data.sheet;
    assert.equal(sheet.build.free, false);
    assert.equal(sheet.build.prestige, 0);
    assert.equal(sheet.build.adjust.pv, 0);

    cheat.sheet.build.attributes.for = 5;
    assert.equal((await load(player.cookie, cheat)).status, 400);
    assert.equal((await load(player.cookie, { ...file, kind: 'NPC' })).status, 403);
    assert.equal((await load(outsider.cookie, file)).status, 404);
    assert.equal((await load(player.cookie, { nada: 1 })).status, 400);
    assert.equal((await load(master.cookie, { ...file, kind: 'NPC' })).status, 201);
  });
});
