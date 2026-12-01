import { Module } from '@nestjs/common';
import { SuperAdminController } from './super-admin.controller';
import { PublicPlatformContactController } from './public-platform-contact.controller';
import { SuperAdminService } from './super-admin.service';
import { PlatformConfigService } from './platform-config.service';
import { AuthModule } from '../auth/auth.module';
import { LeadsModule } from '../leads/leads.module';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { StorageModule } from '../../common/storage/storage.module';

@Module({
  imports: [AuthModule, LeadsModule, PrismaModule, StorageModule],
  controllers: [SuperAdminController, PublicPlatformContactController],
  providers: [SuperAdminService, PlatformConfigService],
  exports: [PlatformConfigService],
})
export class SuperAdminModule {}
