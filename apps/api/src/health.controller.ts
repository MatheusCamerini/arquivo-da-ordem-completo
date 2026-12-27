import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './common/prisma.service.js';

@Controller()
export class HealthController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Get('health')
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Banco indisponível');
    }
    return { status: 'ok' };
  }
}
