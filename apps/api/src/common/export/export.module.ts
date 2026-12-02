import { Global, Module } from '@nestjs/common';
import { ChromiumRendererService } from './chromium-renderer.service';
import { TenantLogoService } from './tenant-logo.service';
import { DocumentCacheService } from './document-cache.service';
import { XlsxExportService } from './xlsx-export.service';
import { ExportController } from './export.controller';

@Global()
@Module({
  controllers: [ExportController],
  providers: [
    ChromiumRendererService,
    TenantLogoService,
    DocumentCacheService,
    XlsxExportService,
  ],
  exports: [
    ChromiumRendererService,
    TenantLogoService,
    DocumentCacheService,
    XlsxExportService,
  ],
})
export class ExportModule {}
