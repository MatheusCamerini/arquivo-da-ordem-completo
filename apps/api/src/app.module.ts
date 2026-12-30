import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { SessionGuard } from './auth/session.guard.js';
import { SessionService } from './auth/session.service.js';
import { CampaignGuard } from './campaigns/campaign.guard.js';
import { CampaignsController } from './campaigns/campaigns.controller.js';
import { CampaignsService } from './campaigns/campaigns.service.js';
import { PrismaModule } from './common/prisma.service.js';
import { RateLimiter } from './common/rate-limit.js';
import { BackupController } from './backup/backup.controller.js';
import { BackupService } from './backup/backup.service.js';
import { RestoreController } from './backup/restore.controller.js';
import { RestoreService } from './backup/restore.service.js';
import { DocumentsController } from './documents/documents.controller.js';
import { DocumentsService } from './documents/documents.service.js';
import { CombatController } from './combat/combat.controller.js';
import { CombatService } from './combat/combat.service.js';
import { CharactersController } from './characters/characters.controller.js';
import { CharactersService } from './characters/characters.service.js';
import { RulesController } from './rules/rules.controller.js';
import { RulesService } from './rules/rules.service.js';
import { RollsController } from './rolls/rolls.controller.js';
import { RollsService } from './rolls/rolls.service.js';
import { MapsController } from './maps/maps.controller.js';
import { MapsService } from './maps/maps.service.js';
import { HealthController } from './health.controller.js';
import { RealtimeGateway } from './realtime/realtime.gateway.js';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController, BackupController, CombatController, DocumentsController, RestoreController, CampaignsController, CharactersController, HealthController, MapsController, RollsController, RulesController],
  providers: [
    AuthService,
    BackupService,
    CombatService,
    DocumentsService,
    RestoreService,
    SessionService,
    SessionGuard,
    CampaignGuard,
    CampaignsService,
    CharactersService,
    MapsService,
    RollsService,
    RulesService,
    RateLimiter,
    RealtimeGateway,
  ],
})
export class AppModule {}
