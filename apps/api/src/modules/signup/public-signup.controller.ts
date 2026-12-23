import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import {
  setAccessTokenCookie,
  syncTenantBrandCookie,
} from '../../common/utils/auth-cookie.util';
import { getClientIp } from '../../common/utils/request-ip';
import { PublicSignupDto } from './dto/public-signup.dto';
import { PublicSignupService } from './public-signup.service';

@Controller('public/signup')
export class PublicSignupController {
  constructor(private readonly publicSignupService: PublicSignupService) {}

  @Public()
  @Get('config')
  getPublicSignupConfig() {
    const turnstileRequired = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
    const turnstileSiteKey =
      process.env.TURNSTILE_SITE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
      null;

    return {
      turnstileRequired,
      turnstileSiteKey,
    };
  }

  @Public()
  @Get('check-slug')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  async checkSlug(@Query('slug') slug = '') {
    return this.publicSignupService.checkSlugAvailability(slug);
  }

  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async registerChurch(
    @Body() dto: PublicSignupDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
  ) {
    const userAgent =
      typeof req.get === 'function' ? req.get('user-agent') : undefined;

    const { message, accessToken, user, expiresIn, expiresAt, checkout } =
      await this.publicSignupService.registerChurch(
        dto,
        getClientIp(req),
        userAgent,
      );

    setAccessTokenCookie(res, req, accessToken, expiresIn);
    syncTenantBrandCookie(res, req, user.tenant);

    return {
      message,
      user,
      expiresIn,
      expiresAt,
      ...(checkout ? { checkout } : {}),
    };
  }
}
