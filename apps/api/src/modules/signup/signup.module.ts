import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { TurnstileService } from '../../common/security/turnstile.service';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { PublicSignupController } from './public-signup.controller';
import { PublicSignupService } from './public-signup.service';

@Module({
  imports: [PrismaModule, AuthModule, BillingModule],
  controllers: [PublicSignupController],
  providers: [TurnstileService, PublicSignupService],
  exports: [PublicSignupService],
})
export class SignupModule {}
