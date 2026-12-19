import { Module, forwardRef } from '@nestjs/common';
import { MembrosService } from './membros.service';
import { MembrosController } from './membros.controller';
import { MemberImportService } from './import/member-import.service';
import { SolicitacoesCadastroService } from './solicitacoes-cadastro.service';
import { PublicSolicitacoesController } from './public-solicitacoes.controller';
import { SolicitacoesCadastroController } from './solicitacoes-cadastro.controller';
import { ExportModule } from '../../common/export';
import { StorageModule } from '../../common/storage/storage.module';
import { MembrosDocumentRendererService } from './export/membros-document-renderer.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [StorageModule, ExportModule, NotificationsModule, forwardRef(() => AuthModule)],
  controllers: [
    // SolicitacoesCadastroController ('membros/solicitacoes') deve vir antes de
    // MembrosController ('membros') para nao ser capturado por @Get(':id').
    PublicSolicitacoesController,
    SolicitacoesCadastroController,
    MembrosController,
  ],
  providers: [MembrosService, MemberImportService, SolicitacoesCadastroService, MembrosDocumentRendererService],
  exports: [MembrosService, MemberImportService, SolicitacoesCadastroService],
})
export class MembrosModule {}
