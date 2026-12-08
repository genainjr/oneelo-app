import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { ExportModule } from '../../common/export';
import { GruposDocumentRendererService } from './export/grupos-document-renderer.service';
import { GruposController } from './grupos.controller';
import { GruposService } from './grupos.service';

@Module({
  imports: [AuthorizationModule, ExportModule],
  controllers: [GruposController],
  providers: [GruposService, GruposDocumentRendererService],
  exports: [GruposService],
})
export class GruposModule {}
