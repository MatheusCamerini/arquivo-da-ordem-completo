// Testes de integração das fichas: visibilidade, permissões e valores calculados.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { call, connect, register, startServer, url, wait } from './helpers.mjs';

describe('fichas', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, ana, bia, outsider, base, stop, anaPc, biaPc, npc, threat;
  const sheet = async (user, id) => (await call('GET', `${base}/${id}`, { cookie: user.cookie })).data;
  const patch = (user, id, body) => call('PATCH', `${base}/${id}`, { cookie: user.cookie, body });
  const vitals = (user, id, body) => call('POST', `${base}/${id}/vitals`, { cookie: user.cookie, body });
  const create = async (user, body) => call('POST', base, { cookie: user.cookie, body });

  before(async () => {
    stop = await startServer();
    master = await register('f-mestre');
    ana = await register('f-ana');
    bia = await register('f-bia');
    outsider = await register('f-intruso');
    const campaign = (await call('POST', '/api/campaigns', { cookie: master.cookie, body: { name: 'Fichas' } })).data;
    base = `/api/campaigns/${campaign.id}/characters`;
    const invite = await call('POST', `/api/campaigns/${campaign.id}/invites`, { cookie: master.cookie, body: {} });
    for (const u of [ana, bia]) {
      await call('POST', '/api/invites/join', { cookie: u.cookie, body: { code: invite.data.code } });
    }
  });
  after(() => stop());

  test('criação: jogador só cria o próprio personagem', async () => {
    assert.equal((await create(ana, { name: 'X', kind: 'NPC' })).status, 403);
    anaPc = (await create(ana, { name: 'Ana', ownerId: bia.id })).data.id;
    biaPc = (await create(bia, { name: 'Bia' })).data.id;
    npc = (await create(master, { name: 'Segredo', kind: 'NPC' })).data.id;
    threat = (await create(master, { name: 'Criatura', kind: 'THREAT' })).data.id;
    assert.equal((await sheet(ana, anaPc)).ownerId, ana.id, 'ownerId enviado pelo jogador é ignorado');
    assert.equal((await create(master, { name: 'Y', ownerId: outsider.id })).status, 400);
  });

  test('jogador não enxerga fichas alheias nem NPCs; não membro não enxerga nada', async () => {
    const list = (await call('GET', base, { cookie: ana.cookie })).data;
    assert.deepEqual(list.map((c) => c.id), [anaPc]);
    for (const id of [biaPc, npc, threat]) {
      assert.equal((await call('GET', `${base}/${id}`, { cookie: ana.cookie })).status, 404);
      assert.equal((await patch(ana, id, { version: 1, name: 'z' })).status, 404);
      assert.equal((await vitals(ana, id, { stat: 'pv', delta: -1 })).status, 404);
      assert.equal((await call('DELETE', `${base}/${id}`, { cookie: ana.cookie })).status, 404);
    }
    assert.equal((await call('GET', base, { cookie: outsider.cookie })).status, 404);
    assert.equal((await call('GET', base, { cookie: master.cookie })).data.length, 4);
  });

  test('ficha de outra campanha não é acessível trocando o id na URL', async () => {
    const own = (await call('POST', '/api/campaigns', { cookie: outsider.cookie, body: { name: 'Minha' } })).data;
    const url2 = `/api/campaigns/${own.id}/characters/${npc}`;
    assert.equal((await call('GET', url2, { cookie: outsider.cookie })).status, 404);
    assert.equal((await call('DELETE', url2, { cookie: outsider.cookie })).status, 404);
  });

  test('o servidor calcula os máximos; bloqueio após concluir a criação', async () => {
    let s = await sheet(ana, anaPc);
    const build = {
      ...s.sheet.build,
      classId: 'especialista',
      originId: 'desgarrado',
      attributes: { agi: 2, for: 0, int: 3, pre: 3, vig: 1 },
    };
    const saved = await patch(ana, anaPc, { version: s.version, build });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.deepEqual(saved.data.vitals.pv, { current: 18, max: 18, temp: 0 });
    assert.equal(saved.data.derived.peMax, 6);
    assert.equal((await patch(ana, anaPc, { version: s.version, name: 'velho' })).status, 409);
    s = saved.data;
    const promoted = await patch(ana, anaPc, { version: s.version, build: { ...build, prestige: 200 } });
    assert.equal(promoted.status, 403, 'prestígio é do mestre');
    const early = await patch(ana, anaPc, { version: s.version, inCreation: false });
    assert.equal(early.status, 400, 'ficha restrita incompleta não é concluída pelo jogador');
    assert.equal((await patch(master, anaPc, { version: s.version, inCreation: false })).status, 200);
    s = await sheet(ana, anaPc);
    assert.equal(s.can.build, false);
    assert.equal((await patch(ana, anaPc, { version: s.version, build })).status, 403);
    assert.equal((await patch(ana, anaPc, { version: s.version, inCreation: true })).status, 403);
    assert.equal((await patch(ana, anaPc, { version: s.version, revealed: true })).status, 403);
    assert.equal((await patch(ana, anaPc, { version: s.version, ownerId: bia.id })).status, 403);
    assert.equal((await patch(ana, anaPc, { version: s.version, pv: 999 })).status, 400);
    assert.equal((await call('DELETE', `${base}/${anaPc}`, { cookie: ana.cookie })).status, 403);
    const profile = { ...s.sheet.profile, history: 'Veio de longe.' };
    assert.equal((await patch(ana, anaPc, { version: s.version, profile })).status, 200);
  });

  test('o servidor usa o inventário para Defesa e carga', async () => {
    let s = await sheet(ana, anaPc);
    const item = { category: 'protecao', catalogId: 'protecao-leve', name: 'Colete', quantity: 1, spaces: 0, notes: '', equipped: true };
    const saved = await patch(ana, anaPc, { version: s.version, gear: { ...s.sheet.gear, inventory: [item] } });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.derived.defense, 17);
    assert.deepEqual(saved.data.derived.load, { used: 2, capacity: 2, max: 4, overloaded: false });
  });

  test('PV: limites, pontos temporários e alterações simultâneas', async () => {
    await vitals(master, anaPc, { stat: 'pv', temp: 3 });
    let r = await vitals(ana, anaPc, { stat: 'pv', delta: -5 });
    assert.deepEqual(r.data.pv, { current: 16, max: 18, temp: 0 });
    r = await vitals(ana, anaPc, { stat: 'pv', delta: 100 });
    assert.equal(r.data.pv.current, 18);
    await Promise.all(Array.from({ length: 6 }, () => vitals(ana, anaPc, { stat: 'pv', delta: -1 })));
    assert.equal((await sheet(ana, anaPc)).vitals.pv.current, 12);
    assert.equal((await vitals(ana, anaPc, { stat: 'pv' })).status, 400);
    const campaignUrl = base.replace('/characters', '');
    await call('PATCH', campaignUrl, { cookie: master.cookie, body: { settings: { playersEditVitals: false } } });
    assert.equal((await vitals(ana, anaPc, { stat: 'pv', delta: -1 })).status, 403);
  });

  test('NPC revelado mostra só nome e texto liberado', async () => {
    let s = await sheet(master, npc);
    await patch(master, npc, {
      version: s.version,
      revealed: true,
      publicInfo: 'Um bibliotecário.',
      notes: [{ type: 'anotacao', text: 'É o culpado.' }],
    });
    assert.deepEqual(await sheet(ana, npc), {
      id: npc, name: 'Segredo', kind: 'NPC', access: 'public', publicInfo: 'Um bibliotecário.',
    });
    s = await sheet(ana, anaPc);
    assert.equal((await patch(ana, npc, { version: 2, name: 'meu' })).status, 403);
    assert.equal((await vitals(ana, npc, { stat: 'pv', delta: -1 })).status, 403);
  });

  test('tempo real: só mestre e dono são avisados de uma ficha', async () => {
    const [m, a, b] = await Promise.all([master, ana, bia].map((u) => connect(u.cookie)));
    await wait();
    for (const s of [m, a, b]) s.events.length = 0;
    await vitals(master, biaPc, { stat: 'pv', delta: -1 });
    await vitals(master, threat, { stat: 'pv', delta: -1 });
    await wait();
    const ids = (s) => s.events.filter(([n]) => n === 'character.changed').map(([, p]) => p.characterId);
    assert.deepEqual(ids(m), [biaPc, threat]);
    assert.deepEqual(ids(b), [biaPc]);
    assert.deepEqual(ids(a), []);
    for (const s of [m, a, b]) s.close();
  });

  test('ficha restrita recusa o que as regras não permitem; só o mestre libera', async () => {
    const id = (await create(ana, { name: 'Regras' })).data.id;
    let s = await sheet(ana, id);
    const base = { ...s.sheet.build, classId: 'ocultista', originId: 'academico' };
    const send = async (user, extra) => patch(user, id, { version: s.version, build: { ...base, ...extra } });

    const trail = await send(ana, { trailId: 'conduite' });
    assert.equal(trail.status, 400, 'trilha antes de NEX 10%');
    assert.equal((await send(ana, { attributes: { agi: 5, for: 1, int: 1, pre: 1, vig: 1 } })).status, 400);
    assert.equal((await send(ana, { rituals: ['cicatrizacao', 'aprimorar-mente'] })).status, 400, '2º círculo em NEX 5%');
    assert.equal((await send(ana, { rituals: ['cicatrizacao', 'luz', 'decadencia', 'definhar'] })).status, 400);
    assert.equal((await send(ana, { paranormal: [{ id: 'sensitivo' }] })).status, 400, 'sem Transcender');
    assert.equal((await send(ana, { adjust: { ...base.adjust, pv: 50 } })).status, 403);
    assert.equal((await send(ana, { skills: { luta: { degree: 0, bonus: 20 } } })).status, 403);
    assert.equal((await send(ana, { free: true })).status, 403);

    const ok = await send(ana, { rituals: ['cicatrizacao', 'luz', 'decadencia'] });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    s = ok.data;
    const freed = await send(master, { free: true });
    assert.equal(freed.status, 200);
    s = freed.data;
    const anything = await send(ana, { free: true, trailId: 'conduite', attributes: { agi: 5, for: 5, int: 5, pre: 5, vig: 5 } });
    assert.equal(anything.status, 200, 'ficha livre não trava');
    s = anything.data;
    // Voltando a restrita, o que já estava errado não impede salvar outras coisas; só não pode piorar.
    const strict = await send(master, { free: false, trailId: 'conduite', attributes: s.sheet.build.attributes, rituals: s.sheet.build.rituals });
    assert.equal(strict.status, 200, JSON.stringify(strict.data));
    s = strict.data;
    const same = { trailId: 'conduite', attributes: s.sheet.build.attributes, rituals: s.sheet.build.rituals };
    assert.equal((await send(ana, { ...same, affinity: '' })).status, 200);
    s = await sheet(ana, id);
    assert.equal((await send(ana, { ...same, powers: ['ocultista.criar-selo'] })).status, 400);
  });

});
