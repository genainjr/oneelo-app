import { Module } from '@nestjs/common';
import { StorageModule } from '../../common/storage/storage.module';
import { TurnstileService } from '../../common/security/turnstile.service';
import { PlanModule } from '../../common/plan/plan.module';
import { PublicWebsiteController } from './public-website.controller';
import { VercelDomainsService } from './vercel-domains.service';
import { WebsiteController } from './website.controller';
import { WebsiteService } from './website.service';

@Module({
  imports: [StorageModule, PlanModule],
  controllers: [PublicWebsiteController, WebsiteController],
  providers: [WebsiteService, VercelDomainsService, TurnstileService],
  exports: [WebsiteService],
})
export class WebsiteModule {}
