import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { PlatformConfigService } from './platform-config.service';

@Controller('public')
export class PublicPlatformContactController {
  constructor(private readonly platformConfigService: PlatformConfigService) {}

  @Public()
  @Get('platform-contact')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  async getPublicContact(@Res({ passthrough: true }) res: Response) {
    res.setHeader(
      'Cache-Control',
      'public, max-age=60, s-maxage=60, stale-while-revalidate=300',
    );
    return this.platformConfigService.getPublicContact();
  }
}
