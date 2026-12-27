import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import argon2 from 'argon2';
import { hashToken, newToken, safeEqual } from '../common/crypto.js';
import { env } from '../common/env.js';
import { PrismaService } from '../common/prisma.service.js';
import { Prisma } from '../generated/client.js';

const RESET_TTL_MS = 60 * 60_000;

@Injectable()
export class AuthService {
  // Usado quando o e-mail não existe, para o tempo de resposta não revelar isso.
  private readonly dummyHash = argon2.hash(newToken());

  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async register(input: { name: string; email: string; password: string }) {
    try {
      return await this.db.user.create({
        data: { name: input.name, email: input.email, passwordHash: await argon2.hash(input.password) },
        select: { id: true, name: true, email: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Este e-mail já está cadastrado');
      }
      throw error;
    }
  }

  async verifyLogin(email: string, password: string) {
    const user = await this.db.user.findUnique({ where: { email } });
    const ok = await argon2.verify(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !ok) throw new UnauthorizedException('E-mail ou senha incorretos');
    return { id: user.id, name: user.name, email: user.email };
  }

  /** Sem envio de e-mail: o dono do site gera o link usando ADMIN_KEY. */
  async createResetLink(adminKey: string, email: string) {
    if (!env.adminKey) throw new NotFoundException();
    if (!safeEqual(adminKey, env.adminKey)) throw new UnauthorizedException('Chave de administração incorreta');
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('Não há conta com este e-mail');
    const token = newToken();
    await this.db.$transaction([
      this.db.passwordReset.deleteMany({ where: { userId: user.id } }),
      this.db.passwordReset.create({
        data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
      }),
    ]);
    // O token vai no fragmento (#), que não é enviado ao servidor nem aparece em logs.
    return { url: `${env.origins[0]}/redefinir-senha#${token}` };
  }

  /** Troca a senha e encerra todas as sessões. Devolve o id do usuário. */
  async resetPassword(token: string, password: string) {
    const passwordHash = await argon2.hash(password);
    return this.db.$transaction(async (tx) => {
      const tokenHash = hashToken(token);
      const claimed = await tx.passwordReset.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Link inválido ou expirado');
      const { userId } = await tx.passwordReset.findUniqueOrThrow({ where: { tokenHash } });
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.authSession.deleteMany({ where: { userId } });
      return userId;
    });
  }
}
