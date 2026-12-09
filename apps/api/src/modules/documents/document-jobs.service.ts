import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import type { RenderedDocument } from '../../common/export';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import {
  getPlanCapabilities,
  throwPlanFeatureRestricted,
  type PlanFeatureKey,
} from '../../common/utils/tenant-plan';
import {
  FormatoDocumento,
  GroupTerminology,
  Plano,
  StatusDocumentJob,
  TipoDocumento,
} from '@prisma/client';
import { CreateDocumentJobDto } from './dto/create-document-job.dto';
import { FilterDocumentJobsDto } from './dto/filter-document-jobs.dto';

@Injectable()
export class DocumentJobsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
  ) {}

  private resolveRequiredFeatureForDocumentType(
    tipoDocumento: TipoDocumento,
  ): PlanFeatureKey {
    if (tipoDocumento === TipoDocumento.CARTEIRINHA_INDIVIDUAL) {
      return 'memberCardIndividual';
    }
    if (tipoDocumento === TipoDocumento.CARTEIRINHAS_LOTE) {
      return 'memberCardBatchA4';
    }
    return 'documentCenter';
  }

  private async assertPlanFeature(tenantId: string, feature: PlanFeatureKey) {
    if (this.planEnforcement) {
      await this.planEnforcement.assertFeatureEnabled(tenantId, feature);
      return;
    }

    const tenantModel = this.prisma.tenant ?? this.prisma.client?.tenant;
    if (typeof tenantModel?.findUnique === 'function') {
      const tenant = await tenantModel.findUnique({
        where: { id: tenantId },
        select: { plano: true, limiteMembros: true },
      });
      if (
        tenant &&
        !getPlanCapabilities(tenant.plano ?? Plano.GRATUITO, tenant.limiteMembros)[
          feature
        ]
      ) {
        throwPlanFeatureRestricted(feature);
      }
    }
  }

  async computeCarteirinhaVersionHash(
    tenantId: string,
    memberId: string,
    formato: FormatoDocumento,
  ): Promise<string | null> {
    const member = await this.prisma.client.membro?.findFirst?.({
      where: { id: memberId, tenantId, deletedAt: null },
      select: {
        id: true,
        nome: true,
        nomeExibicao: true,
        cargo: true,
        matricula: true,
        fotoUrl: true,
        cpf: true,
        rg: true,
        sexo: true,
        estadoCivil: true,
        dataNascimento: true,
        dataBatismo: true,
        updatedAt: true,
        tenant: {
          select: {
            nome: true,
            logoUrl: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!member) {
      return null;
    }

    const TEMPLATE_VERSION = 'v5-no-shadow-prod-qr-cnh';
    const validadeAno = new Date().getFullYear() + 1;
    const payload = [
      TEMPLATE_VERSION,
      member.id,
      member.nome,
      member.nomeExibicao ?? '',
      member.cargo ?? '',
      member.matricula ?? '',
      member.fotoUrl ?? '',
      member.cpf ?? '',
      member.rg ?? '',
      member.sexo ?? '',
      member.estadoCivil ?? '',
      member.dataNascimento?.toISOString() ?? '',
      member.dataBatismo?.toISOString() ?? '',
      member.updatedAt?.toISOString() ?? '',
      member.tenant?.nome ?? '',
      member.tenant?.logoUrl ?? '',
      validadeAno,
      formato,
    ].join('::');

    return createHash('sha256').update(payload).digest('hex');
  }

  async computeBatchCarteirinhasVersionHash(
    tenantId: string,
    memberIds?: string[],
  ): Promise<string | null> {
    const where: any = {
      tenantId,
      deletedAt: null,
      status: 'ATIVO',
    };

    if (memberIds && memberIds.length > 0) {
      where.id = { in: memberIds };
    }

    const [tenant, members] = await Promise.all([
      this.prisma.client.tenant?.findFirst?.({
        where: { id: tenantId },
        select: { nome: true, logoUrl: true, updatedAt: true },
      }),
      this.prisma.client.membro?.findMany?.({
        where,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          nome: true,
          nomeExibicao: true,
          cargo: true,
          matricula: true,
          fotoUrl: true,
          cpf: true,
          rg: true,
          sexo: true,
          estadoCivil: true,
          dataNascimento: true,
          dataBatismo: true,
          updatedAt: true,
        },
      }),
    ]);

    if (!tenant || !members || members.length === 0) {
      return null;
    }

    const TEMPLATE_VERSION = 'v5-no-shadow-prod-qr-cnh';
    const validadeAno = new Date().getFullYear() + 1;
    const membersPayload = members
      .map((m: any) =>
        [
          m.id,
          m.nome,
          m.nomeExibicao ?? '',
          m.cargo ?? '',
          m.matricula ?? '',
          m.fotoUrl ?? '',
          m.cpf ?? '',
          m.rg ?? '',
          m.sexo ?? '',
          m.estadoCivil ?? '',
          m.dataNascimento?.toISOString() ?? '',
          m.dataBatismo?.toISOString() ?? '',
          m.updatedAt?.toISOString() ?? '',
        ].join(';'),
      )
      .join('|');

    const fullPayload = [
      TEMPLATE_VERSION,
      tenant.nome,
      tenant.logoUrl ?? '',
      tenant.updatedAt?.toISOString() ?? '',
      validadeAno,
      members.length,
      membersPayload,
    ].join('::');

    return createHash('sha256').update(fullPayload).digest('hex');
  }

  async createJob(
    tenantId: string,
    requestedByUserId: string | null,
    dto: CreateDocumentJobDto,
  ) {
    if (!tenantId) {
      throw new BadRequestException('tenantId é obrigatório para criar um job.');
    }

    await this.assertPlanFeature(
      tenantId,
      this.resolveRequiredFeatureForDocumentType(dto.tipoDocumento),
    );

    let versionHash = dto.versionHash;

    if (!versionHash && dto.tipoDocumento === TipoDocumento.CARTEIRINHA_INDIVIDUAL) {
      const memberId = dto.parametros?.memberId;
      if (memberId) {
        versionHash = (await this.computeCarteirinhaVersionHash(tenantId, memberId, dto.formato)) ?? undefined;
      }
    } else if (!versionHash && dto.tipoDocumento === TipoDocumento.CARTEIRINHAS_LOTE) {
      const memberIds = dto.parametros?.memberIds;
      versionHash = (await this.computeBatchCarteirinhasVersionHash(tenantId, memberIds)) ?? undefined;
    }

    // Se houver versionHash e já existir um job CONCLUÍDO com esse hash, formato e tipo, reaproveita
    if (versionHash) {
      const existing = await this.findExistingCompletedJob(
        tenantId,
        dto.tipoDocumento,
        versionHash,
        dto.formato,
      );
      if (existing) {
        return existing;
      }
    }

    return this.prisma.client.documentJob.create({
      data: {
        tenantId,
        requestedByUserId,
        tipoDocumento: dto.tipoDocumento,
        formato: dto.formato,
        parametros: dto.parametros ?? {},
        versionHash: versionHash ?? dto.versionHash ?? null,
        status: StatusDocumentJob.PENDING,
      },
    });
  }

  async findExistingCompletedJob(
    tenantId: string,
    tipoDocumento: TipoDocumento,
    versionHash: string,
    formato?: FormatoDocumento,
  ) {
    const where: any = {
      tenantId,
      tipoDocumento,
      versionHash,
      status: StatusDocumentJob.COMPLETED,
      storageKey: { not: null },
    };
    if (formato) {
      where.formato = formato;
    }

    return this.prisma.client.documentJob.findFirst({
      where,
      orderBy: { completedAt: 'desc' },
    });
  }

  private isFinanceReportJob(job: {
    tipoDocumento: TipoDocumento;
    parametros?: unknown;
  }): boolean {
    return (
      job.tipoDocumento === TipoDocumento.RELATORIO &&
      (job.parametros as Record<string, unknown> | null | undefined)?.modulo ===
        'financeiro'
    );
  }

  private async hasActiveFinancePermission(
    tenantId: string,
    userId?: string | null,
  ): Promise<boolean> {
    if (!userId) return false;
    const model =
      this.prisma.financePermission ?? this.prisma.client?.financePermission;
    if (typeof model?.findUnique !== 'function') return false;
    const permission = await model.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      select: { role: true, revokedAt: true },
    });
    return Boolean(permission && !permission.revokedAt);
  }

  async getJobById(tenantId: string, jobId: string, user?: JwtPayload) {
    const job = await this.prisma.client.documentJob.findFirst({
      where: { id: jobId, tenantId },
      include: {
        requestedByUser: {
          select: { id: true, nome: true, email: true },
        },
      },
    });

    if (!job) {
      throw new NotFoundException('Documento ou job não encontrado.');
    }

    await this.assertPlanFeature(
      tenantId,
      this.resolveRequiredFeatureForDocumentType(job.tipoDocumento),
    );

    if (this.isFinanceReportJob(job)) {
      const canAccessFinance = await this.hasActiveFinancePermission(
        tenantId,
        user?.sub,
      );
      if (!canAccessFinance) {
        throw new ForbiddenException(
          'Acesso negado: permissão financeira insuficiente.',
        );
      }
    }

    return job;
  }

  getDocumentLogicalKey(job: any): string {
    const params = (job.parametros as Record<string, any>) || {};
    if (job.tipoDocumento === TipoDocumento.CARTEIRINHA_INDIVIDUAL && params.memberId) {
      return `carteirinha:${params.memberId}:${job.formato}`;
    }
    if (
      job.tipoDocumento === TipoDocumento.ESCALA_PDF ||
      job.tipoDocumento === TipoDocumento.ESCALA_PNG
    ) {
      const periodo =
        params.mes && params.ano
          ? `${params.ano}-${params.mes}`
          : params.mesAno || params.escalaId || 'geral';
      const min = params.ministerioId || 'geral';
      const pag = params.pagina ?? 1;
      return `escala:${min}:${periodo}:${pag}:${job.formato}`;
    }
    if (
      job.tipoDocumento === TipoDocumento.AGENDA_PDF ||
      job.tipoDocumento === TipoDocumento.AGENDA_PNG
    ) {
      const periodo =
        params.dataInicio && params.dataFim
          ? `${params.dataInicio}_${params.dataFim}`
          : params.mesAno || params.agendaId || 'geral';
      const min = params.ministerioId || 'geral';
      const pag = params.pagina ?? 1;
      return `agenda:${min}:${periodo}:${pag}:${job.formato}`;
    }
    if (job.tipoDocumento === TipoDocumento.CARTEIRINHAS_LOTE) {
      return `carteirinhas_lote:${job.tenantId}`;
    }
    if (job.tipoDocumento === TipoDocumento.RELATORIO) {
      if (params.modulo === 'grupos') {
        return `relatorio:grupos:${params.perfil || 'todos'}:${params.search || ''}:${params.onlyMyGroups ? 'meus' : 'todos'}:${job.formato}`;
      }
      if (params.modulo === 'financeiro') {
        return `relatorio:financeiro:${params.startDate || ''}:${params.endDate || ''}:${params.status || ''}:${params.type || ''}:${params.source || ''}:${params.accountId || ''}:${params.categoryId || ''}:${params.eventoId || ''}:${params.memberId || ''}:${params.recurringGroupId || ''}:${params.description || ''}:${job.formato}`;
      }
    }
    return `job:${job.id}`;
  }

  async listJobs(tenantId: string, query: FilterDocumentJobsDto, user?: JwtPayload) {
    await this.assertPlanFeature(tenantId, 'documentCenter');

    const limit = Math.min(Math.max(parseInt(query.limit ?? '20', 10), 1), 100);
    const offset = Math.max(parseInt(query.offset ?? '0', 10), 0);

    const where: any = { tenantId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.categoria) {
      if (query.categoria === 'ESCALAS') {
        where.tipoDocumento = {
          in: [TipoDocumento.ESCALA_PDF, TipoDocumento.ESCALA_PNG],
        };
      } else if (query.categoria === 'AGENDA') {
        where.tipoDocumento = {
          in: [TipoDocumento.AGENDA_PDF, TipoDocumento.AGENDA_PNG],
        };
      } else if (query.categoria === 'CARTEIRINHAS') {
        where.tipoDocumento = TipoDocumento.CARTEIRINHA_INDIVIDUAL;
      } else if (query.categoria === 'CARTEIRINHAS_LOTE') {
        where.tipoDocumento = TipoDocumento.CARTEIRINHAS_LOTE;
      } else if (
        query.categoria === 'RELATORIOS' ||
        query.categoria === 'GRUPOS' ||
        query.categoria === 'FINANCEIRO'
      ) {
        where.tipoDocumento = TipoDocumento.RELATORIO;
      }
    } else if (query.tipoDocumento) {
      if ((query.tipoDocumento as any) === 'ESCALAS') {
        where.tipoDocumento = {
          in: [TipoDocumento.ESCALA_PDF, TipoDocumento.ESCALA_PNG],
        };
      } else if ((query.tipoDocumento as any) === 'AGENDA') {
        where.tipoDocumento = {
          in: [TipoDocumento.AGENDA_PDF, TipoDocumento.AGENDA_PNG],
        };
      } else {
        where.tipoDocumento = query.tipoDocumento;
      }
    }

    const [allJobs, canAccessFinance] = await Promise.all([
      this.prisma.client.documentJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          requestedByUser: {
            select: { id: true, nome: true, email: true },
          },
        },
      }),
      this.hasActiveFinancePermission(tenantId, user?.sub),
    ]);

    const visibleJobs = allJobs.filter((job) => {
      if (this.isFinanceReportJob(job) && !canAccessFinance) {
        return false;
      }
      const modulo = (job.parametros as Record<string, any> | null)?.modulo;
      if (query.categoria === 'GRUPOS') {
        return modulo === 'grupos';
      }
      if (query.categoria === 'FINANCEIRO') {
        return modulo === 'financeiro';
      }
      return true;
    });

    // Auto-heal: se algum documento já tem storageKey ou fileSize mas está marcado como PROCESSING,
    // corrige imediatamente para COMPLETED no retorno e persiste no banco
    for (const job of visibleJobs) {
      if (
        job.status === StatusDocumentJob.PROCESSING &&
        (job.storageKey || job.fileSize)
      ) {
        job.status = StatusDocumentJob.COMPLETED;
        this.prisma.client.documentJob
          .update({
            where: { id: job.id },
            data: {
              status: StatusDocumentJob.COMPLETED,
              completedAt: job.completedAt || new Date(),
            },
          })
          .catch(() => undefined);
      }
    }

    // Mantém apenas o registro mais recente (último válido) por entidade de documento
    const seenKeys = new Set<string>();
    const deduplicated: typeof visibleJobs = [];

    for (const job of visibleJobs) {
      const key = this.getDocumentLogicalKey(job);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        deduplicated.push(job);
      }
    }

    const rawItems = deduplicated.slice(offset, offset + limit);
    const total = deduplicated.length;

    // Enriquece os itens com metadados detalhados de membro, ministério e período
    const memberIds = Array.from(
      new Set(
        rawItems
          .filter((j) => j.tipoDocumento === TipoDocumento.CARTEIRINHA_INDIVIDUAL)
          .map((j) => (j.parametros as any)?.memberId)
          .filter(Boolean),
      ),
    );

    const ministerioIds = Array.from(
      new Set(
        rawItems
          .map((j) => (j.parametros as any)?.ministerioId)
          .filter(Boolean),
      ),
    );

    const [membros, ministerios] = await Promise.all([
      memberIds.length > 0 && this.prisma.client.membro
        ? this.prisma.client.membro.findMany({
            where: { id: { in: memberIds }, tenantId },
            select: {
              id: true,
              nome: true,
              nomeExibicao: true,
              cargo: true,
              matricula: true,
              fotoUrl: true,
            },
          })
        : [],
      ministerioIds.length > 0 && this.prisma.client.ministerio
        ? this.prisma.client.ministerio.findMany({
            where: { id: { in: ministerioIds }, tenantId },
            select: { id: true, nome: true },
          })
        : [],
    ]);

    const memberMap = new Map(((membros as any[]) || []).map((m) => [m.id, m]));
    const ministerioMap = new Map(((ministerios as any[]) || []).map((m) => [m.id, m]));

    const MESES_PT = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    const items = rawItems.map((job) => {
      const params = (job.parametros as Record<string, any>) || {};
      let detalhes: any = null;

      if (job.tipoDocumento === TipoDocumento.CARTEIRINHA_INDIVIDUAL) {
        const member = memberMap.get(params.memberId);
        const nomeMembro = member?.nomeExibicao || member?.nome || 'Membro';
        const role = member?.cargo || 'Membro';
        const mat = member?.matricula || (member?.id ? `ROL-${member.id.slice(0, 6).toUpperCase()}` : '');
        detalhes = {
          titulo: nomeMembro,
          subtitulo: mat ? `${role} • ${mat}` : role,
          fotoUrl: member?.fotoUrl || null,
          cargo: role,
          matricula: mat,
          membroId: member?.id || params.memberId,
        };
      } else if (job.tipoDocumento === TipoDocumento.ESCALA_PDF || job.tipoDocumento === TipoDocumento.ESCALA_PNG) {
        const ministerio = params.ministerioId ? ministerioMap.get(params.ministerioId) : null;
        const ministerioNome = ministerio?.nome || (params.ministerioId ? 'Ministério' : 'Todos os Ministérios');
        const m = Number(params.mes);
        const a = Number(params.ano);
        const periodo = m >= 1 && m <= 12 && a ? `${MESES_PT[m]} de ${a}` : 'Escala Mensal';
        detalhes = {
          titulo: `Escala de ${periodo}`,
          subtitulo: ministerioNome,
          ministerioNome,
          periodo,
          mes: params.mes,
          ano: params.ano,
        };
      } else if (job.tipoDocumento === TipoDocumento.AGENDA_PDF || job.tipoDocumento === TipoDocumento.AGENDA_PNG) {
        const ministerio = params.ministerioId ? ministerioMap.get(params.ministerioId) : null;
        const ministerioNome = ministerio?.nome || 'Agenda Geral';
        let periodo = 'Agenda de Eventos';
        if (params.dataInicio && params.dataFim) {
          const formatBr = (dStr: string) => {
            const parts = dStr.split('-');
            return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dStr;
          };
          periodo = `${formatBr(params.dataInicio)} a ${formatBr(params.dataFim)}`;
        }
        detalhes = {
          titulo: `Agenda: ${periodo}`,
          subtitulo: ministerioNome,
          ministerioNome,
          periodo,
          dataInicio: params.dataInicio,
          dataFim: params.dataFim,
        };
      } else if (job.tipoDocumento === TipoDocumento.CARTEIRINHAS_LOTE) {
        detalhes = {
          titulo: 'Carteirinhas em Lote (Folha A4)',
          subtitulo: 'Todos os membros ativos da igreja',
        };
      } else if (job.tipoDocumento === TipoDocumento.RELATORIO) {
        if (params.modulo === 'grupos') {
          const terminologyTitles: Record<string, string> = {
            [GroupTerminology.CELULAS]: 'Saúde — Células',
            [GroupTerminology.PEQUENOS_GRUPOS]: 'Saúde — Pequenos Grupos',
            [GroupTerminology.GRUPOS_CRESCIMENTO]: 'Saúde — Grupos de Crescimento',
          };
          const titulo =
            terminologyTitles[params.groupTerminology] ||
            'Saúde — Grupos de Crescimento';
          const filterParts = [
            params.perfil ? `Perfil: ${params.perfil}` : null,
            params.search ? `Busca: ${params.search}` : null,
            params.onlyMyGroups ? 'Somente meus grupos' : null,
          ].filter(Boolean);
          detalhes = {
            titulo,
            subtitulo:
              filterParts.length > 0
                ? filterParts.join(' • ')
                : 'Panorama geral dos grupos',
            modulo: 'grupos',
          };
        } else if (params.modulo === 'financeiro') {
          const formatBr = (dStr: string) => {
            const parts = String(dStr).slice(0, 10).split('-');
            return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dStr;
          };
          let periodo = 'Movimentações financeiras';
          if (params.startDate && params.endDate) {
            periodo =
              params.startDate === params.endDate
                ? formatBr(params.startDate)
                : `${formatBr(params.startDate)} a ${formatBr(params.endDate)}`;
          } else if (params.startDate) {
            periodo = `A partir de ${formatBr(params.startDate)}`;
          } else if (params.endDate) {
            periodo = `Até ${formatBr(params.endDate)}`;
          }
          const extraParts = [
            params.type === 'INCOME'
              ? 'Entradas'
              : params.type === 'EXPENSE'
                ? 'Saídas'
                : null,
            params.status ? String(params.status) : null,
            params.description ? `Busca: ${params.description}` : null,
          ].filter(Boolean);
          detalhes = {
            titulo: 'Extrato Financeiro',
            subtitulo: [periodo, ...extraParts].join(' • '),
            periodo,
            modulo: 'financeiro',
          };
        }
      }

      return {
        ...job,
        detalhes,
      };
    });

    return {
      items,
      total,
      limit,
      offset,
    };
  }

  async persistReportExport(params: {
    storageService: SupabaseStorageService;
    tenantId: string;
    userId: string;
    modulo: 'grupos' | 'financeiro';
    parametros: Record<string, unknown>;
    document: RenderedDocument;
  }) {
    const tenantModel = this.prisma.tenant ?? this.prisma.client?.tenant;
    if (typeof tenantModel?.findUnique === 'function') {
      const tenant = await tenantModel.findUnique({
        where: { id: params.tenantId },
        select: { plano: true, limiteMembros: true },
      });
      if (
        tenant &&
        !getPlanCapabilities(tenant.plano ?? Plano.GRATUITO, tenant.limiteMembros)
          .documentCenter
      ) {
        return;
      }
    }

    const cleanEtag = (params.document.etag || '').replace(/"/g, '');
    const tipoDocumento = TipoDocumento.RELATORIO;
    const formato = FormatoDocumento.PDF;
    const targetLogicalKey = this.getDocumentLogicalKey({
      id: 'pending',
      tenantId: params.tenantId,
      tipoDocumento,
      formato,
      parametros: params.parametros,
    });

    try {
      const previousJobs = await this.prisma.client.documentJob.findMany({
        where: {
          tenantId: params.tenantId,
          tipoDocumento,
          formato,
          storageKey: { not: null },
        },
        select: {
          id: true,
          tenantId: true,
          tipoDocumento: true,
          formato: true,
          storageKey: true,
          parametros: true,
        },
      });

      const obsoleteIds: string[] = [];
      for (const prev of previousJobs) {
        if (this.getDocumentLogicalKey(prev) === targetLogicalKey) {
          obsoleteIds.push(prev.id);
          if (prev.storageKey) {
            await params.storageService
              .deleteObject('tenant-documents', prev.storageKey)
              .catch(() => undefined);
          }
        }
      }

      if (obsoleteIds.length > 0) {
        await this.prisma.client.documentJob.deleteMany({
          where: { id: { in: obsoleteIds } },
        });
      }
    } catch {
      // Ignora erro de limpeza para não travar exportação
    }

    const storagePath = `tenants/${params.tenantId}/documents/reports/${params.modulo}-${cleanEtag || Date.now()}.pdf`;
    await params.storageService.uploadPublicObject(
      'tenant-documents',
      storagePath,
      params.document.buffer,
      params.document.mimeType,
    );

    return this.recordCompletedExport({
      tenantId: params.tenantId,
      requestedByUserId: params.userId,
      tipoDocumento,
      formato,
      versionHash: cleanEtag || undefined,
      parametros: params.parametros,
      storageKey: storagePath,
      fileName: params.document.fileName,
      fileSize: params.document.buffer.byteLength,
    });
  }

  async recordCompletedExport(params: {
    tenantId: string;
    requestedByUserId?: string;
    tipoDocumento: TipoDocumento;
    formato: FormatoDocumento;
    versionHash?: string;
    parametros?: any;
    storageKey: string;
    fileName: string;
    fileSize: number;
  }) {
    return this.prisma.client.documentJob.create({
      data: {
        tenantId: params.tenantId,
        requestedByUserId: params.requestedByUserId ?? null,
        tipoDocumento: params.tipoDocumento,
        formato: params.formato,
        parametros: params.parametros ?? {},
        versionHash: params.versionHash ?? null,
        storageKey: params.storageKey,
        fileName: params.fileName,
        fileSize: params.fileSize,
        status: StatusDocumentJob.COMPLETED,
        completedAt: new Date(),
      },
    });
  }

  async claimNextPendingJob(allowedTypes?: TipoDocumento[]) {
    const where: any = {
      status: StatusDocumentJob.PENDING,
      tentativas: { lt: 3 },
    };

    if (allowedTypes && allowedTypes.length > 0) {
      where.tipoDocumento = { in: allowedTypes };
    }

    // Busca o job pendente mais antigo com menos de 3 tentativas
    const candidate = await this.prisma.client.documentJob.findFirst({
      where,
      orderBy: { createdAt: 'asc' },
    });

    if (!candidate) {
      return null;
    }

    // Trava atômica atualizando para PROCESSING
    return this.prisma.client.documentJob.update({
      where: { id: candidate.id },
      data: {
        status: StatusDocumentJob.PROCESSING,
        tentativas: { increment: 1 },
      },
      include: {
        tenant: true,
      },
    });
  }

  async completeJob(
    jobId: string,
    data: {
      storageKey: string;
      fileName: string;
      fileSize?: number;
    },
  ) {
    return this.prisma.client.documentJob.update({
      where: { id: jobId },
      data: {
        status: StatusDocumentJob.COMPLETED,
        storageKey: data.storageKey,
        fileName: data.fileName,
        fileSize: data.fileSize ?? null,
        completedAt: new Date(),
        erroMensagem: null,
      },
    });
  }

  async failJob(jobId: string, errorMessage: string) {
    return this.prisma.client.documentJob.update({
      where: { id: jobId },
      data: {
        status: StatusDocumentJob.FAILED,
        erroMensagem: errorMessage.slice(0, 1000),
      },
    });
  }

  async retryJob(tenantId: string, jobId: string, user?: JwtPayload) {
    const job = await this.getJobById(tenantId, jobId, user);

    return this.prisma.client.documentJob.update({
      where: { id: job.id },
      data: {
        status: StatusDocumentJob.PENDING,
        tentativas: 0,
        erroMensagem: null,
      },
    });
  }
}
