import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { TurnstileService } from '../../common/security/turnstile.service';
import { AuthModule } from '../auth/auth.module';
import { PublicSignupController } from './public-signup.controller';
import { PublicSignupService } from './public-signup.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [PublicSignupController],
  providers: [TurnstileService, PublicSignupService],
  exports: [PublicSignupService],
})
export class SignupModule {}
