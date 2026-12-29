import { Inject } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { ServerEvents, type Role } from '@ordem/shared';
import type { Server, Socket } from 'socket.io';
import { SessionService } from '../auth/session.service.js';
import { env } from '../common/env.js';
import { PrismaService } from '../common/prisma.service.js';

const rooms = {
  user: (id: string) => `user:${id}`,
  session: (id: string) => `session:${id}`,
  campaign: (id: string, role: Role) => `campaign:${id}:${role === 'MASTER' ? 'master' : 'players'}`,
};

/** Somente servidor -> cliente. Alterações entram pela API HTTP. */
@WebSocketGateway({
  transports: ['websocket'],
  allowRequest: (req: { headers: { origin?: string } }, done: (err: string | null, ok: boolean) => void) =>
    done(null, env.origins.includes(req.headers.origin ?? '')),
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() private server!: Server;

  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PrismaService) private readonly db: PrismaService,
  ) {}

  afterInit(server: Server) {
    server.use(async (socket, next) => {
      try {
        const session = await this.sessions.resolve(socket.handshake.headers.cookie);
        if (!session) return next(new Error('unauthorized'));
        const memberships = await this.db.campaignMember.findMany({ where: { userId: session.user.id } });
        // As salas são escolhidas pelo servidor; o cliente não pede entrada.
        await socket.join([
          rooms.user(session.user.id),
          rooms.session(session.id),
          ...memberships.map((m) => rooms.campaign(m.campaignId, m.role)),
        ]);
        socket.data = { userId: session.user.id, expiresAt: session.expiresAt.getTime() };
        next();
      } catch {
        next(new Error('unavailable'));
      }
    });
  }

  handleConnection(socket: Socket) {
    const msLeft = Math.min(socket.data.expiresAt - Date.now(), 2 ** 31 - 1);
    const timer = setTimeout(() => socket.disconnect(true), msLeft);
    void this.announce(socket.data.userId);
    socket.on('disconnecting', () => {
      clearTimeout(timer);
      socket.data.campaignRooms = [...socket.rooms].filter((r) => r.startsWith('campaign:'));
    });
  }

  handleDisconnect(socket: Socket) {
    for (const room of (socket.data.campaignRooms ?? []) as string[]) this.presenceChanged(room.split(':')[1]!);
  }

  /** Avisa os mestres das campanhas deste usuário que a presença mudou. */
  private async announce(userId: string) {
    const memberships = await this.db.campaignMember.findMany({ where: { userId } });
    for (const m of memberships) this.presenceChanged(m.campaignId);
  }

  async onlineUserIds(campaignId: string) {
    const sockets = await this.server
      .in([rooms.campaign(campaignId, 'MASTER'), rooms.campaign(campaignId, 'PLAYER')])
      .fetchSockets();
    return new Set(sockets.map((s) => s.data.userId as string));
  }

  presenceChanged(campaignId: string) {
    this.server.to(rooms.campaign(campaignId, 'MASTER')).emit(ServerEvents.presenceChanged, { campaignId });
  }

  campaignChanged(campaignId: string) {
    this.server
      .to([rooms.campaign(campaignId, 'MASTER'), rooms.campaign(campaignId, 'PLAYER')])
      .emit(ServerEvents.campaignChanged, { campaignId });
  }

  /** Só avisa que mudou; cada cliente busca pela API o que pode ver. */
  characterChanged(campaignId: string, characterId: string, ownerId: string | null, playersToo: boolean) {
    const to = [rooms.campaign(campaignId, 'MASTER')];
    if (playersToo) to.push(rooms.campaign(campaignId, 'PLAYER'));
    else if (ownerId) to.push(rooms.user(ownerId));
    this.server.to(to).emit(ServerEvents.characterChanged, { campaignId, characterId });
  }

  mapChanged(campaignId: string, mapId: string, playersToo: boolean) {
    const to = [rooms.campaign(campaignId, 'MASTER')];
    if (playersToo) to.push(rooms.campaign(campaignId, 'PLAYER'));
    this.server.to(to).emit(ServerEvents.mapChanged, { campaignId, mapId });
  }

  combatChanged(campaignId: string) {
    this.server
      .to([rooms.campaign(campaignId, 'MASTER'), rooms.campaign(campaignId, 'PLAYER')])
      .emit(ServerEvents.combatChanged, { campaignId });
  }

  /** Rolagem secreta só avisa o mestre e quem rolou. */
  rollsChanged(campaignId: string, authorId: string, secret: boolean) {
    const to = [rooms.campaign(campaignId, 'MASTER'), secret ? rooms.user(authorId) : rooms.campaign(campaignId, 'PLAYER')];
    this.server.to(to).emit(ServerEvents.rollsChanged, { campaignId });
  }

  addMember(userId: string, campaignId: string, role: Role) {
    this.server.in(rooms.user(userId)).socketsJoin(rooms.campaign(campaignId, role));
    this.campaignChanged(campaignId);
    this.presenceChanged(campaignId);
  }

  removeMember(userId: string, campaignId: string) {
    this.server
      .in(rooms.user(userId))
      .socketsLeave([rooms.campaign(campaignId, 'MASTER'), rooms.campaign(campaignId, 'PLAYER')]);
    this.server.to(rooms.user(userId)).emit(ServerEvents.accessRevoked, { campaignId });
    this.campaignChanged(campaignId);
  }

  campaignDeleted(campaignId: string) {
    const all = [rooms.campaign(campaignId, 'MASTER'), rooms.campaign(campaignId, 'PLAYER')];
    this.server.to(all).emit(ServerEvents.accessRevoked, { campaignId });
    this.server.socketsLeave(all);
  }

  disconnectSession(sessionId: string) {
    this.server.in(rooms.session(sessionId)).disconnectSockets(true);
  }

  disconnectUser(userId: string) {
    this.server.in(rooms.user(userId)).disconnectSockets(true);
  }
}
