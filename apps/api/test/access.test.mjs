// Testes de integração: contas, campanhas, convites e tempo real.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { adminKey, call, connect, register, startServer, url, wait } from './helpers.mjs';

describe('acesso e permissões', { skip: !url && 'TEST_DATABASE_URL não definida' }, () => {
  let master, player, outsider, campaign, other, code, stop;

  before(async () => {
    stop = await startServer();
    master = await register('mestre');
    player = await register('jogador');
    outsider = await register('intruso');
  });
  after(() => stop());

  test('senha e token não vazam; cookie é HttpOnly', async () => {
    assert.match(master.setCookie, /HttpOnly/);
    assert.match(master.setCookie, /SameSite=Lax/);
    const me = await call('GET', '/api/auth/me', { cookie: master.cookie });
    assert.deepEqual(Object.keys(me.data).sort(), ['email', 'id', 'name']);
    assert.equal((await call('GET', '/api/auth/me')).status, 401);
  });

  test('alteração sem origem conhecida é recusada (CSRF)', async () => {
    for (const from of [null, 'https://site-malicioso.example']) {
      const res = await call('POST', '/api/campaigns', { cookie: master.cookie, body: { name: 'X1' }, from });
      assert.equal(res.status, 403);
    }
  });

  test('não membro não enxerga a campanha', async () => {
    campaign = (await call('POST', '/api/campaigns', { cookie: master.cookie, body: { name: 'Caso Um' } })).data;
    other = (await call('POST', '/api/campaigns', { cookie: outsider.cookie, body: { name: 'Outra' } })).data;
    const base = `/api/campaigns/${campaign.id}`;
    assert.equal((await call('GET', base, { cookie: outsider.cookie })).status, 404);
    assert.equal((await call('PATCH', base, { cookie: outsider.cookie, body: { name: 'invadida' } })).status, 404);
    assert.equal((await call('DELETE', base, { cookie: outsider.cookie })).status, 404);
    assert.equal((await call('GET', '/api/campaigns/1', { cookie: outsider.cookie })).status, 404);
  });

  test('convite de uso único dá entrada só como jogador', async () => {
    const invite = await call('POST', `/api/campaigns/${campaign.id}/invites`, {
      cookie: master.cookie,
      body: { maxUses: 1 },
    });
    assert.equal(invite.status, 201);
    code = invite.data.code;
    const join = () => call('POST', '/api/invites/join', { cookie: player.cookie, body: { code, role: 'MASTER' } });
    assert.equal((await join()).status, 200);
    assert.equal((await join()).status, 200, 'quem já é membro não consome outro uso');
    const late = await call('POST', '/api/invites/join', { cookie: outsider.cookie, body: { code } });
    assert.equal(late.status, 400, 'convite esgotado');
    const seen = (await call('GET', `/api/campaigns/${campaign.id}`, { cookie: player.cookie })).data;
    assert.equal(seen.role, 'PLAYER');
    assert.equal(seen.settings, undefined);
    assert.ok(seen.members.every((m) => m.email === undefined && m.online === undefined));
  });

  test('jogador não usa rotas do mestre', async () => {
    const base = `/api/campaigns/${campaign.id}`;
    const cookie = player.cookie;
    assert.equal((await call('PATCH', base, { cookie, body: { name: 'minha' } })).status, 403);
    assert.equal((await call('DELETE', base, { cookie })).status, 403);
    assert.equal((await call('GET', `${base}/invites`, { cookie })).status, 403);
    assert.equal((await call('POST', `${base}/invites`, { cookie, body: {} })).status, 403);
    assert.equal((await call('DELETE', `${base}/members/${master.id}`, { cookie })).status, 403);
  });

  test('mestre não remove membros nem convites de outra campanha', async () => {
    const res = await call('DELETE', `/api/campaigns/${other.id}/members/${player.id}`, { cookie: outsider.cookie });
    assert.equal(res.status, 404);
    const invite = await call('POST', `/api/campaigns/${campaign.id}/invites`, { cookie: master.cookie, body: {} });
    const revoke = await call('DELETE', `/api/campaigns/${other.id}/invites/${invite.data.id}`, {
      cookie: outsider.cookie,
    });
    assert.equal(revoke.status, 404);
  });

  test('socket exige sessão e origem; eventos ficam na campanha; remoção corta o acesso', async () => {
    await assert.rejects(connect(''));
    await assert.rejects(connect(master.cookie, 'https://site-malicioso.example'));
    const [m, p, o] = await Promise.all([master, player, outsider].map((u) => connect(u.cookie)));
    await wait();
    const base = `/api/campaigns/${campaign.id}`;
    const seen = (await call('GET', base, { cookie: master.cookie })).data;
    assert.equal(seen.members.find((x) => x.userId === player.id).online, true);
    assert.ok(!p.events.some(([name]) => name === 'presence.changed'));

    for (const s of [m, p, o]) s.events.length = 0;
    await call('PATCH', base, { cookie: master.cookie, body: { name: 'Caso Um (revisto)' } });
    await wait();
    assert.ok(p.events.some(([name]) => name === 'campaign.changed'));
    assert.equal(o.events.length, 0, 'intruso não recebe nada');

    assert.equal((await call('DELETE', `${base}/members/${player.id}`, { cookie: master.cookie })).status, 204);
    await wait();
    assert.ok(p.events.some(([name]) => name === 'access.revoked'));
    p.events.length = 0;
    await call('PATCH', base, { cookie: master.cookie, body: { name: 'Depois da remoção' } });
    await wait();
    assert.equal(p.events.length, 0);
    assert.equal((await call('GET', base, { cookie: player.cookie })).status, 404);
    for (const s of [m, p, o]) s.close();
  });

  test('redefinição de senha: chave obrigatória, uso único, derruba sessões', async () => {
    const wrong = await call('POST', '/api/auth/admin/password-reset', { body: { adminKey: 'errada', email: player.email } });
    assert.equal(wrong.status, 401);
    const link = await call('POST', '/api/auth/admin/password-reset', { body: { adminKey, email: player.email } });
    assert.equal(link.status, 200);
    const token = link.data.url.split('#')[1];
    const socket = await connect(player.cookie);
    const reset = () => call('POST', '/api/auth/password-reset', { body: { token, password: 'outra-senha-segura' } });
    assert.equal((await reset()).status, 204);
    await wait();
    assert.equal(socket.connected, false);
    assert.equal((await reset()).status, 400);
    assert.equal((await call('GET', '/api/auth/me', { cookie: player.cookie })).status, 401);
    const login = await call('POST', '/api/auth/login', { body: { email: player.email, password: 'outra-senha-segura' } });
    assert.equal(login.status, 200);
  });

  test('logout invalida a sessão e excesso de tentativas é barrado', async () => {
    assert.equal((await call('POST', '/api/auth/logout', { cookie: outsider.cookie })).status, 204);
    assert.equal((await call('GET', '/api/auth/me', { cookie: outsider.cookie })).status, 401);
    let last;
    for (let i = 0; i < 11; i++) {
      last = await call('POST', '/api/auth/login', { body: { email: 'ninguem@teste.local', password: 'x' } });
    }
    assert.equal(last.status, 429);
  });
});
