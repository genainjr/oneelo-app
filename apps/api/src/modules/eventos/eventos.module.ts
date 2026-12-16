import { Module } from '@nestjs/common';
import { EventosService } from './eventos.service';
import { EventosController } from './eventos.controller';
import { EventoInscricoesService } from './evento-inscricoes.service';
import { AuthorizationModule } from '../../common/authorization/authorization.module';
import { EventoDocumentRendererService } from './export/evento-document-renderer.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentsModule } from '../documents/documents.module';
import { StorageModule } from '../../common/storage/storage.module';
import { PlanModule } from '../../common/plan/plan.module';

@Module({
  imports: [
    AuthorizationModule,
    NotificationsModule,
    DocumentsModule,
    StorageModule,
    PlanModule,
  ],
  controllers: [EventosController],
  providers: [
    EventosService,
    EventoInscricoesService,
    EventoDocumentRendererService,
  ],
  exports: [
    EventosService,
    EventoInscricoesService,
    EventoDocumentRendererService,
  ],
})
export class EventosModule {}
