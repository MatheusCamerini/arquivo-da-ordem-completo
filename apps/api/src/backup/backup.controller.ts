import { Controller, Get, Inject, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SessionGuard } from '../auth/session.guard.js';
import { CampaignGuard, MasterOnly, Member, type Membership } from '../campaigns/campaign.guard.js';
import { BackupService } from './backup.service.js';

@Controller('api/campaigns/:campaignId')
@UseGuards(SessionGuard, CampaignGuard)
export class BackupController {
  constructor(@Inject(BackupService) private readonly backups: BackupService) {}

  @Get('storage')
  @MasterOnly()
  storage(@Member() member: Membership) {
    return this.backups.storage(member.campaignId);
  }

  @Get('backup')
  @MasterOnly()
  async download(@Member() member: Membership, @Res() res: Response) {
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="backup-campanha.zip"',
      'Cache-Control': 'private, no-store',
    });
    try {
      await this.backups.write(member.campaignId, res);
    } catch (e) {
      // Os cabeçalhos já saíram: derruba a conexão para o arquivo não parecer completo.
      console.error(e);
      res.destroy();
    }
  }
}
