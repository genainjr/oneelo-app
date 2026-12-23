import {
  Injectable,
  Logger,
  Optional,
  Inject,
  forwardRef,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  InternalServerErrorException,
  ServiceUnavailableException,
  ConflictException,
  OnModuleInit,
} from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateEscalaDto, ModoCriacaoEscala } from './dto/create-escala.dto';
import { UpdateEscalaDto } from './dto/update-escala.dto';
import { FilterEscalaDto } from './dto/filter-escala.dto';
import { FilterEscalaVisualizacaoDto } from './dto/filter-escala-visualizacao.dto';
import { ManageEscalaItemDto } from './dto/manage-escala-item.dto';
import { ConfirmarEscalaItemDto } from './dto/confirmar-escala-item.dto';
import { ReorderDiasDto } from './dto/reorder-dias.dto';
import { ToggleDiaFuncaoOcultaDto } from './dto/toggle-dia-funcao-oculta.dto';
import { EventosElegiveisDto } from './dto/eventos-elegiveis.dto';
import { AddEscalaDiaDto } from './dto/add-escala-dia.dto';
import { UpdateEscalaDiaEventoDto } from './dto/update-escala-dia-evento.dto';
import { ExportEscalaDto } from './dto/export-escala.dto';
import { UpdateAgendamentoExportacaoDto } from './dto/agendamento-exportacao.dto';
import { EscalaDocumentRendererService } from './export/escala-document-renderer.service';
import type {
  EscalaDocumentInput,
  EscalaExportResult,
} from './export/escala-document.types';
import {
  AcaoAuditoria,
  MinistryRole,
  NotificationAudienceType,
  NotificationOrigin,
  Prisma,
  Role,
  StatusConfirmacao,
  StatusEscala,
  StatusEvento,
  StatusMembro,
  StatusDocumentJob,
  TipoDocumento,
  FormatoDocumento,
  Plano,
} from '@prisma/client';
import { getPlanCapabilities } from '../../common/utils/tenant-plan';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationDispatchService } from '../notifications/services/notification-dispatch.service';
import { DocumentJobsService } from '../documents/document-jobs.service';
import { DocumentWorkerService } from '../documents/document-worker.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import { RenderedDocument } from '../../common/export';
import {
  validarConflitosEscala,
  NovaAlocacao,
  ItemEscalaExistente,
} from './conflitos/validador-conflitos';

@Injectable()
export class EscalasService implements OnModuleInit {
  private readonly logger = new Logger(EscalasService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,
    private readonly escalaDocumentRenderer: EscalaDocumentRendererService,
    @Optional()
    private readonly notificationDispatch?: NotificationDispatchService,
    @Optional()
    private readonly documentJobsService?: DocumentJobsService,
    @Optional()
    private readonly documentWorkerService?: DocumentWorkerService,
    @Optional()
    private readonly storageService?: SupabaseStorageService,
  ) {}

  onModuleInit() {
    if (!this.documentWorkerService) return;
    const handler = {
      process: async (job: any) => {
        const params = (job.parametros as Record<string, any>) || {};
        const formato = job.tipoDocumento === TipoDocumento.ESCALA_PNG ? 'png' : 'pdf';
        const systemUser: JwtPayload = {
          sub: 'system-cron',
          email: 'cron@oneelo.local',
          role: Role.ADMIN,
          tenantId: job.tenantId,
        };
        const spDateStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Sao_Paulo',
          day: '2-digit',
        }).format(new Date());
        const currentDay = Number(spDateStr) || new Date().getDate();
        const weeklyPage = Math.ceil(currentDay / 7);

        const doc = await this.exportar(
          job.tenantId,
          {
            mes: String(params.mes),
            ano: String(params.ano),
            ministerioId: params.ministerioId,
            formato,
            ...(formato === 'png' ? { pagina: params.pagina ?? weeklyPage } : {}),
          },
          systemUser,
        );
        if (!doc || doc.kind !== 'single' || doc.notModified) {
          throw new Error('Não foi possível renderizar o arquivo da escala.');
        }
        return {
          buffer: doc.buffer,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
        };
      },
      onCompleted: async (completedJob: any) => {
        await this.notifyLeadersForScheduledExportJob(completedJob);
      },
    };
    this.documentWorkerService.registerHandler(TipoDocumento.ESCALA_PDF, handler);
    this.documentWorkerService.registerHandler(TipoDocumento.ESCALA_PNG, handler);
  }

  private appendDiaFilter(where: any, diaFilter: any) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
      { dias: { some: diaFilter } },
    ];
  }

  private applyEscalaPendenciasFilter(
    where: any,
    requestedStatus?: StatusEscala,
  ): boolean {
    if (requestedStatus && requestedStatus !== StatusEscala.PUBLICADA) {
      return false;
    }

    where.status = StatusEscala.PUBLICADA;
    this.appendDiaFilter(where, {
      itens: {
        some: { statusConfirmacao: StatusConfirmacao.PENDENTE },
      },
    });

    return true;
  }

  private applyItemPendenciasFilter(
    itemWhere: any,
    escalaWhere: any,
    requestedStatus?: StatusEscala,
  ): boolean {
    if (requestedStatus && requestedStatus !== StatusEscala.PUBLICADA) {
      return false;
    }

    escalaWhere.status = StatusEscala.PUBLICADA;
    itemWhere.statusConfirmacao = StatusConfirmacao.PENDENTE;

    return true;
  }

  private getDateRangeForScheduleDay(date: Date) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);

    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    return { start, end };
  }

  private isValidStatusTransition(current: StatusEscala, next: StatusEscala) {
    return (
      (current === StatusEscala.RASCUNHO && next === StatusEscala.PUBLICADA) ||
      (current === StatusEscala.PUBLICADA && next === StatusEscala.ENCERRADA) ||
      (current === StatusEscala.PUBLICADA && next === StatusEscala.RASCUNHO) ||
      (current === StatusEscala.ENCERRADA && next === StatusEscala.PUBLICADA)
    );
  }

  private assertEscalaAbertaParaEdicao(status: StatusEscala) {
    if (status === StatusEscala.ENCERRADA) {
      throw new BadRequestException(
        'Não é possível alterar uma escala encerrada. Reabra a escala antes de editar.',
      );
    }
  }

  /**
   * Verifica se o usuário BASIC tem role de LEADER ou ASSISTANT_LEADER no ministério.
   */
  private async checkMinistryAccess(
    ministerioId: string,
    memberId: string | undefined,
  ): Promise<void> {
    if (!memberId) {
      throw new ForbiddenException(
        'Acesso negado: usuário não vinculado a um membro.',
      );
    }

    const membership = await this.prisma.ministerioMembro.findUnique({
      where: {
        ministerioId_membroId: { ministerioId, membroId: memberId },
      },
    });

    if (
      !membership ||
      (membership.role !== MinistryRole.LEADER &&
        membership.role !== MinistryRole.ASSISTANT_LEADER)
    ) {
      throw new ForbiddenException(
        'Acesso negado: você não lidera este ministério.',
      );
    }
  }

  private async assertCanManageScheduleMinistry(
    tenantId: string,
    ministerioId: string,
    user: JwtPayload,
  ) {
    const ministerio = await this.prisma.ministerio.findFirst({
      where: { id: ministerioId, tenantId, ativo: true, usaEscalas: true },
      select: { id: true },
    });

    if (!ministerio) {
      throw new BadRequestException(
        'Ministério não encontrado ou não utiliza escalas.',
      );
    }

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(ministerioId, user.memberId);
    }
  }

  private resolveModoCriacao(dto: CreateEscalaDto) {
    const diasSemana = dto.diasSemana ?? [];
    const eventoIds = dto.eventoIds ?? [];

    if (new Set(eventoIds).size !== eventoIds.length) {
      throw new BadRequestException(
        'Não repita o mesmo evento na criação da escala.',
      );
    }

    if (diasSemana.length > 0 && eventoIds.length > 0) {
      throw new BadRequestException(
        'Escolha dias da semana ou eventos. Os dois modos não podem ser combinados.',
      );
    }

    const modo =
      dto.modoCriacao ??
      (eventoIds.length > 0
        ? ModoCriacaoEscala.EVENTOS
        : diasSemana.length > 0
          ? ModoCriacaoEscala.DIAS_SEMANA
          : ModoCriacaoEscala.VAZIA);

    if (modo === ModoCriacaoEscala.EVENTOS && eventoIds.length === 0) {
      throw new BadRequestException(
        'Selecione ao menos um evento para criar a escala.',
      );
    }

    if (modo === ModoCriacaoEscala.DIAS_SEMANA && diasSemana.length === 0) {
      throw new BadRequestException('Selecione ao menos um dia da semana.');
    }

    if (
      (modo === ModoCriacaoEscala.EVENTOS && diasSemana.length > 0) ||
      (modo === ModoCriacaoEscala.DIAS_SEMANA && eventoIds.length > 0) ||
      (modo === ModoCriacaoEscala.VAZIA &&
        (diasSemana.length > 0 || eventoIds.length > 0))
    ) {
      throw new BadRequestException(
        'Os dados enviados não correspondem ao modo de criação.',
      );
    }

    return { modo, diasSemana, eventoIds };
  }

  private toOperationalMidnightUtc(ano: number, mes: number, dia: number) {
    const desiredUtc = Date.UTC(ano, mes - 1, dia, 0, 0, 0, 0);
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const getOffset = (instant: Date) => {
      const parts = Object.fromEntries(
        formatter
          .formatToParts(instant)
          .filter((part) => part.type !== 'literal')
          .map((part) => [part.type, Number(part.value)]),
      );

      return (
        Date.UTC(
          parts.year,
          parts.month - 1,
          parts.day,
          parts.hour,
          parts.minute,
          parts.second,
        ) - instant.getTime()
      );
    };

    let result = desiredUtc - getOffset(new Date(desiredUtc));
    result = desiredUtc - getOffset(new Date(result));
    return new Date(result);
  }

  private getOperationalMonthRange(mes: number, ano: number) {
    const nextMonth = mes === 12 ? 1 : mes + 1;
    const nextYear = mes === 12 ? ano + 1 : ano;

    return {
      start: this.toOperationalMidnightUtc(ano, mes, 1),
      end: this.toOperationalMidnightUtc(nextYear, nextMonth, 1),
    };
  }

  private getOperationalDateKey(date: Date) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .formatToParts(date)
        .filter((part) => part.type !== 'literal')
        .map((part) => [part.type, part.value]),
    );

    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  private getEscalaDiaDateKey(date: Date, eventoId?: string | null) {
    const isLegacyCivilMidnight =
      !eventoId &&
      date.getUTCHours() === 0 &&
      date.getUTCMinutes() === 0 &&
      date.getUTCSeconds() === 0;

    return isLegacyCivilMidnight
      ? date.toISOString().slice(0, 10)
      : this.getOperationalDateKey(date);
  }

  private async findEligibleEventForSchedule(
    client: Prisma.TransactionClient | PrismaService,
    tenantId: string,
    escala: { id: string; ministerioId: string; mes: number; ano: number },
    eventoId: string,
    currentDiaId?: string,
  ) {
    return client.evento.findFirst({
      where: {
        ...this.buildEventosElegiveisWhere(
          tenantId,
          {
            ministerioId: escala.ministerioId,
            mes: escala.mes,
            ano: escala.ano,
          },
          [eventoId],
        ),
        escalasDias: {
          none: {
            escalaId: escala.id,
            id: currentDiaId ? { not: currentDiaId } : undefined,
          },
        },
      },
      select: { id: true, titulo: true, dataInicio: true },
    });
  }

  private buildEventosElegiveisWhere(
    tenantId: string,
    query: EventosElegiveisDto,
    eventoIds?: string[],
  ): Prisma.EventoWhereInput {
    const { start, end } = this.getOperationalMonthRange(query.mes, query.ano);

    return {
      tenantId,
      id: eventoIds ? { in: eventoIds } : undefined,
      status: StatusEvento.AGENDADO,
      dataInicio: { gte: start, lt: end },
      ministerios: {
        some: {
          ministerioId: query.ministerioId,
          requerEscala: true,
        },
      },
      escalasDias: {
        none: {
          escala: {
            ministerioId: query.ministerioId,
            mes: query.mes,
            ano: query.ano,
          },
        },
      },
    };
  }

  async findEventosElegiveis(
    tenantId: string,
    query: EventosElegiveisDto,
    user: JwtPayload,
  ) {
    await this.assertCanManageScheduleMinistry(
      tenantId,
      query.ministerioId,
      user,
    );

    const eventos = await this.prisma.evento.findMany({
      where: this.buildEventosElegiveisWhere(tenantId, query),
      select: {
        id: true,
        titulo: true,
        tipo: true,
        dataInicio: true,
        dataFim: true,
        local: true,
        status: true,
      },
      orderBy: [{ dataInicio: 'asc' }, { titulo: 'asc' }],
    });

    return eventos.map((evento) => ({
      ...evento,
      ministerioId: query.ministerioId,
    }));
  }

  async create(tenantId: string, dto: CreateEscalaDto, user: JwtPayload) {
    await this.assertCanManageScheduleMinistry(
      tenantId,
      dto.ministerioId,
      user,
    );
    const { modo, diasSemana, eventoIds } = this.resolveModoCriacao(dto);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.escala.findUnique({
            where: {
              ministerioId_mes_ano: {
                ministerioId: dto.ministerioId,
                mes: dto.mes,
                ano: dto.ano,
              },
            },
            select: { id: true },
          });

          if (existing) {
            throw new BadRequestException(
              'A escala mensal para este ministério neste mês e ano já existe.',
            );
          }

          let dias: Prisma.EscalaDiaCreateWithoutEscalaInput[] = [];

          if (modo === ModoCriacaoEscala.DIAS_SEMANA) {
            dias = this.gerarDiasDoMes(dto.mes, dto.ano, diasSemana).map(
              (data, ordem) => ({ data, ordem }),
            );
          }

          if (modo === ModoCriacaoEscala.EVENTOS) {
            const eventos = await tx.evento.findMany({
              where: this.buildEventosElegiveisWhere(
                tenantId,
                {
                  ministerioId: dto.ministerioId,
                  mes: dto.mes,
                  ano: dto.ano,
                },
                eventoIds,
              ),
              select: { id: true, titulo: true, dataInicio: true },
              orderBy: [{ dataInicio: 'asc' }, { titulo: 'asc' }],
            });

            if (eventos.length !== eventoIds.length) {
              throw new BadRequestException(
                'Um ou mais eventos não são elegíveis para esta escala.',
              );
            }

            dias = eventos.map((evento, ordem) => ({
              evento: { connect: { id: evento.id } },
              data: evento.dataInicio,
              titulo: evento.titulo,
              ordem,
            }));
          }

          return tx.escala.create({
            data: {
              mes: dto.mes,
              ano: dto.ano,
              observacoes: dto.observacoes,
              ministerioId: dto.ministerioId,
              tenantId,
              status: StatusEscala.RASCUNHO,
              dias: dias.length > 0 ? { create: dias } : undefined,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' || error.code === 'P2034')
      ) {
        throw new BadRequestException(
          'A escala mensal para este ministério neste mês e ano já existe ou está sendo criada.',
        );
      }

      throw error;
    }
  }

  private gerarDiasDoMes(
    mes: number,
    ano: number,
    diasSemana: number[],
  ): Date[] {
    const dias: Date[] = [];
    const totalDias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    for (let d = 1; d <= totalDias; d++) {
      const weekday = new Date(Date.UTC(ano, mes - 1, d)).getUTCDay();
      if (diasSemana.includes(weekday)) {
        dias.push(this.toOperationalMidnightUtc(ano, mes, d));
      }
    }
    return dias;
  }

  private async applyVisualizacaoScope(
    where: any,
    query: FilterEscalaVisualizacaoDto,
    user: JwtPayload,
  ): Promise<boolean> {
    if (query.ministerioId) {
      where.ministerioId = query.ministerioId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.mes) {
      where.mes = parseInt(query.mes, 10);
    }
    if (query.ano) {
      where.ano = parseInt(query.ano, 10);
    }
    if (query.pendentesApenas === 'true') {
      const hasCompatibleStatus = this.applyEscalaPendenciasFilter(
        where,
        query.status,
      );
      if (!hasCompatibleStatus) return false;
    }

    if (user.role !== Role.BASIC) return true;
    if (!user.memberId) return false;

    const participacoes = await this.prisma.ministerioMembro.findMany({
      where: {
        membroId: user.memberId,
        ministerio: {
          ativo: true,
          escalas: { some: {} },
        },
      },
      select: { ministerioId: true },
    });

    const idsParticipados = participacoes.map((p) => p.ministerioId);
    if (idsParticipados.length === 0) return false;

    if (query.ministerioId && !idsParticipados.includes(query.ministerioId)) {
      return false;
    }

    where.ministerioId = query.ministerioId
      ? query.ministerioId
      : { in: idsParticipados };

    return true;
  }

  async findAll(tenantId: string, query: FilterEscalaDto, user: JwtPayload) {
    const where: any = { tenantId };

    if (query.ministerioId) {
      where.ministerioId = query.ministerioId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.mes) {
      where.mes = parseInt(query.mes, 10);
    }
    if (query.ano) {
      where.ano = parseInt(query.ano, 10);
    }
    if (query.pendentesApenas === 'true') {
      const hasCompatibleStatus = this.applyEscalaPendenciasFilter(
        where,
        query.status,
      );
      if (!hasCompatibleStatus) return [];
    }

    if (user.role === Role.BASIC) {
      if (!user.memberId) return [];

      // Buscar ministérios onde é LEADER ou ASSISTANT_LEADER
      const liderados = await this.prisma.ministerioMembro.findMany({
        where: {
          membroId: user.memberId,
          role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
        },
        select: { ministerioId: true },
      });
      const idsLiderados = liderados.map((l) => l.ministerioId);

      if (idsLiderados.length > 0) {
        // Líder/co-líder vê escalas dos seus ministérios
        if (query.ministerioId && !idsLiderados.includes(query.ministerioId)) {
          // Se pediu um ministério específico que não lidera, mostra só onde está escalado
          this.appendDiaFilter(where, {
            itens: { some: { membroId: user.memberId } },
          });
        } else {
          where.ministerioId = { in: idsLiderados };
        }
      } else {
        // Membro comum: vê apenas escalas onde está escalado
        this.appendDiaFilter(where, {
          itens: { some: { membroId: user.memberId } },
        });
      }
    }

    return this.prisma.escala.findMany({
      where,
      include: {
        ministerio: {
          select: { id: true, nome: true },
        },
        _count: {
          select: { dias: true },
        },
      },
      orderBy: [{ ano: 'desc' }, { mes: 'desc' }],
    });
  }

  async findVisualizacao(
    tenantId: string,
    query: FilterEscalaVisualizacaoDto,
    user: JwtPayload,
  ) {
    const where: any = { tenantId };
    const hasAccess = await this.applyVisualizacaoScope(where, query, user);
    if (!hasAccess) return [];

    return this.prisma.escala.findMany({
      where,
      include: {
        ministerio: {
          include: {
            funcoes: { orderBy: { ordem: 'asc' } },
          },
        },
        dias: {
          orderBy: [{ ordem: 'asc' }, { data: 'asc' }],
          include: {
            evento: {
              select: {
                id: true,
                titulo: true,
                dataInicio: true,
                dataFim: true,
                local: true,
                status: true,
                tipo: true,
              },
            },
            funcoesOcultas: { select: { funcaoId: true } },
            itens: {
              include: {
                membro: {
                  select: {
                    id: true,
                    nome: true,
                    nomeExibicao: true,
                    email: true,
                    whatsapp: true,
                    status: true,
                  } as any,
                },
                funcao: true,
              },
              orderBy: {
                membro: { nome: 'asc' },
              },
            },
          },
        },
      },
      orderBy: [
        { ano: 'desc' },
        { mes: 'desc' },
        { ministerio: { nome: 'asc' } },
      ],
    });
  }

  async exportar(
    tenantId: string,
    query: ExportEscalaDto,
    user: JwtPayload,
    ifNoneMatch?: string,
  ): Promise<EscalaExportResult> {
    const queryStartedAt = performance.now();
    const escalas = await this.findVisualizacao(tenantId, query, user);
    if (escalas.length === 0) {
      throw new NotFoundException(
        'Nenhuma escala encontrada para os filtros informados.',
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { nome: true, logoUrl: true },
    });
    if (!tenant) {
      throw new NotFoundException('Organizacao nao encontrada.');
    }

    const input: EscalaDocumentInput = {
      organizationName: tenant.nome,
      logoUrl: tenant.logoUrl,
      schedules: escalas.map((escala) => ({
        id: escala.id,
        ministryName: escala.ministerio.nome,
        month: escala.mes,
        year: escala.ano,
        roles: escala.ministerio.funcoes.map((funcao) => ({
          id: funcao.id,
          name: funcao.nome,
        })),
        days: escala.dias.map((dia) => ({
          date: dia.data,
          title: dia.titulo ?? dia.evento?.titulo,
          hiddenRoleIds: dia.funcoesOcultas.map((funcao) => funcao.funcaoId),
          assignments: dia.itens.map((item) => {
            const membro = item.membro as unknown as {
              nome: string;
              nomeExibicao?: string | null;
            };
            return {
              roleId: item.ministerioFuncaoId,
              memberName:
                membro.nomeExibicao?.trim() ||
                membro.nome.trim().split(/\s+/)[0] ||
                membro.nome,
            };
          }),
        })),
      })),
    };
    const queryMs = Math.round(performance.now() - queryStartedAt);

    try {
      const document = typeof this.escalaDocumentRenderer.renderExport === 'function'
        ? await this.escalaDocumentRenderer.renderExport(
            input,
            query.formato,
            query.pagina ?? 1,
            { ifNoneMatch, queryMs },
          )
        : await this.escalaDocumentRenderer.render(
            input,
            query.formato,
            typeof query.pagina === 'number' ? query.pagina : undefined,
          );

      if (
        document &&
        document.kind === 'single' &&
        !document.notModified &&
        this.documentJobsService &&
        this.storageService
      ) {
        this.persistExportDocument(tenantId, user.sub, query, document).catch((err) =>
          this.logger.warn(`Falha ao registrar escala na Central de Documentos: ${err?.message}`),
        );
      }

      return document;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Nao foi possivel gerar a exportacao da escala.',
      );
    }
  }

  private async persistExportDocument(
    tenantId: string,
    userId: string,
    query: ExportEscalaDto,
    document: RenderedDocument,
  ) {
    if (!this.storageService || !this.documentJobsService) return;

    if (typeof this.prisma.tenant?.findUnique === 'function') {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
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

    const cleanEtag = (document.etag || '').replace(/"/g, '');
    const ext = query.formato === 'png' ? 'png' : 'pdf';
    const tipoDocumento = query.formato === 'png' ? TipoDocumento.ESCALA_PNG : TipoDocumento.ESCALA_PDF;
    const formato = query.formato === 'png' ? FormatoDocumento.PNG : FormatoDocumento.PDF;

    const storagePath = `tenants/${tenantId}/documents/schedules/schedule-${cleanEtag || Date.now()}.${ext}`;

    // Limpa versões anteriores dessa mesma escala para não acumular arquivos órfãos
    try {
      const previousJobs = await this.prisma.client.documentJob.findMany({
        where: {
          tenantId,
          tipoDocumento,
          formato,
          storageKey: { not: null },
        },
        select: { id: true, storageKey: true, parametros: true },
      });

      const obsoleteIds: string[] = [];
      for (const prev of previousJobs) {
        const p = (prev.parametros as any) || {};
        if (p.mes === query.mes && p.ano === query.ano && p.ministerioId === query.ministerioId) {
          obsoleteIds.push(prev.id);
          if (prev.storageKey) {
            await this.storageService.deleteObject('tenant-documents', prev.storageKey).catch(() => undefined);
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

    await this.storageService.uploadPublicObject(
      'tenant-documents',
      storagePath,
      document.buffer,
      document.mimeType,
    );

    await this.documentJobsService.recordCompletedExport({
      tenantId,
      requestedByUserId: userId,
      tipoDocumento,
      formato,
      versionHash: cleanEtag || undefined,
      parametros: {
        mes: query.mes,
        ano: query.ano,
        ministerioId: query.ministerioId,
        pagina: query.pagina,
      },
      storageKey: storagePath,
      fileName: document.fileName,
      fileSize: document.buffer.byteLength,
    });
  }

  async findMinhas(
    tenantId: string,
    query: FilterEscalaVisualizacaoDto,
    user: JwtPayload,
  ) {
    if (!user.memberId) return [];

    const escalaWhere: any = { tenantId };
    if (query.ministerioId) {
      escalaWhere.ministerioId = query.ministerioId;
    }
    if (query.status) {
      escalaWhere.status = query.status;
    }
    if (query.mes) {
      escalaWhere.mes = parseInt(query.mes, 10);
    }
    if (query.ano) {
      escalaWhere.ano = parseInt(query.ano, 10);
    }

    const where: any = {
      membroId: user.memberId,
      escalaDia: {
        escala: escalaWhere,
      },
    };

    if (query.pendentesApenas === 'true') {
      const hasCompatibleStatus = this.applyItemPendenciasFilter(
        where,
        escalaWhere,
        query.status,
      );
      if (!hasCompatibleStatus) return [];
    }

    const itens = (await this.prisma.escalaItem.findMany({
      where,
      include: {
        membro: {
          select: {
            id: true,
            nome: true,
            nomeExibicao: true,
            email: true,
            whatsapp: true,
          } as any,
        },
        funcao: true,
        escalaDia: {
          include: {
            evento: {
              select: {
                id: true,
                titulo: true,
                dataInicio: true,
                dataFim: true,
                local: true,
                status: true,
                tipo: true,
              },
            },
            escala: {
              include: {
                ministerio: { select: { id: true, nome: true } },
              },
            },
          },
        },
      },
    })) as any[];

    return itens
      .sort((a, b) => a.escalaDia.data.getTime() - b.escalaDia.data.getTime())
      .map((item) => ({
        id: item.id,
        escalaDiaId: item.escalaDiaId,
        membroId: item.membroId,
        ministerioFuncaoId: item.ministerioFuncaoId,
        statusConfirmacao: item.statusConfirmacao,
        observacoes: item.observacoes,
        data: item.escalaDia.data,
        titulo: item.escalaDia.titulo ?? item.escalaDia.evento?.titulo ?? null,
        evento: item.escalaDia.evento,
        funcao: item.funcao,
        membro: item.membro,
        escala: item.escalaDia.escala,
      }));
  }

  async findOne(tenantId: string, id: string, user: JwtPayload) {
    const escala = await this.prisma.escala.findFirst({
      where: { id, tenantId },
      include: {
        ministerio: {
          include: {
            funcoes: { orderBy: { ordem: 'asc' } },
          },
        },
        dias: {
          orderBy: { ordem: 'asc' },
          include: {
            evento: {
              select: {
                id: true,
                titulo: true,
                dataInicio: true,
                dataFim: true,
                local: true,
                status: true,
                tipo: true,
              },
            },
            funcoesOcultas: { select: { funcaoId: true } },
            itens: {
              include: {
                membro: {
                  select: {
                    id: true,
                    nome: true,
                    nomeExibicao: true,
                    email: true,
                    whatsapp: true,
                  } as any,
                },
                user: { select: { id: true, nome: true } },
                funcao: true,
              },
            },
          },
        },
      },
    });

    if (!escala) {
      throw new NotFoundException('Escala não encontrada.');
    }

    if (user.role === Role.BASIC) {
      if (!user.memberId) {
        throw new ForbiddenException(
          'Acesso negado: usuário não vinculado a um membro.',
        );
      }

      // Checar se é líder/co-líder do ministério
      const membership = await this.prisma.ministerioMembro.findUnique({
        where: {
          ministerioId_membroId: {
            ministerioId: escala.ministerioId,
            membroId: user.memberId,
          },
        },
      });

      const isLeaderOrAssistant =
        membership &&
        (membership.role === MinistryRole.LEADER ||
          membership.role === MinistryRole.ASSISTANT_LEADER);

      if (!isLeaderOrAssistant) {
        // Verificar se está escalado
        let isEscalado = false;
        for (const d of escala.dias) {
          if (d.itens.some((item) => item.membroId === user.memberId)) {
            isEscalado = true;
            break;
          }
        }
        if (!isEscalado) {
          throw new ForbiddenException(
            'Acesso negado: você não está associado a esta escala.',
          );
        }
      }
    }

    return escala;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateEscalaDto,
    user: JwtPayload,
  ) {
    const escala = await this.findOne(tenantId, id, user);

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    if (dto.status && dto.status !== escala.status) {
      const transicaoValida = this.isValidStatusTransition(
        escala.status,
        dto.status,
      );

      if (!transicaoValida) {
        throw new BadRequestException(
          `Transição de status inválida: não é possível ir de "${escala.status}" para "${dto.status}".`,
        );
      }
    }

    const shouldNotifyPublished =
      escala.status === StatusEscala.RASCUNHO &&
      dto.status === StatusEscala.PUBLICADA &&
      Math.abs(escala.updatedAt.getTime() - escala.createdAt.getTime()) < 1000;

    const data: any = {};
    if (dto.status) data.status = dto.status;
    if (dto.observacoes !== undefined) data.observacoes = dto.observacoes;

    const updated = await this.prisma.escala.update({
      where: { id },
      data,
    });

    if (shouldNotifyPublished) {
      await this.notifyEscalaPublished(tenantId, id);
    }

    return updated;
  }

  private async notifyEscalaPublished(tenantId: string, escalaId: string) {
    const escala = await this.prisma.escala.findFirst({
      where: {
        id: escalaId,
        tenantId,
        status: StatusEscala.PUBLICADA,
      },
      include: {
        ministerio: { select: { nome: true } },
        dias: {
          include: {
            itens: {
              include: {
                membro: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        ativo: true,
                      },
                    },
                  },
                },
                funcao: {
                  select: {
                    nome: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!escala) return;

    const notificationsByUser = new Map<string, { funcaoNome: string }>();

    escala.dias
      .flatMap((dia) => dia.itens)
      .forEach((item) => {
        const user = item.membro.user;
        if (!user?.id || !user.ativo || notificationsByUser.has(user.id))
          return;

        notificationsByUser.set(user.id, {
          funcaoNome: item.funcao.nome,
        });
      });

    if (notificationsByUser.size === 0) return;

    if (this.notificationDispatch) {
      await Promise.all(
        Array.from(notificationsByUser.entries()).map(
          ([userId, notification]) =>
            this.notificationDispatch!.createNotification({
              tenantId,
              origem: NotificationOrigin.SYSTEM_AUTOMATION,
              titulo: 'Você foi escalado',
              mensagem: `Você servirá no ministério de ${escala.ministerio.nome} como ${notification.funcaoNome}. Confirme sua presença.`,
              urlDestino: '/minhas-escalas?pendentesApenas=true',
              tipoPublico: NotificationAudienceType.SPECIFIC_USERS,
              userIds: [userId],
              ministerioId: escala.ministerioId,
              idempotencyKey: `tenant:${tenantId}:escala:${escalaId}:published:${userId}`,
            }),
        ),
      );
      return;
    }

    await Promise.all(
      Array.from(notificationsByUser.entries()).map(([userId, notification]) =>
        this.notificationsService.sendToUsers(tenantId, [userId], {
          title: 'Você foi escalado',
          body: `Você servirá no ministério de ${escala.ministerio.nome} como ${notification.funcaoNome}. Confirme sua presença.`,
          url: '/minhas-escalas?pendentesApenas=true',
        }),
      ),
    );
  }

  private getMembroDisplayName(membro: {
    nome: string;
    nomeExibicao?: string | null;
  }) {
    return membro.nomeExibicao?.trim() || membro.nome;
  }

  private async getLeadershipUserIds(
    tenantId: string,
    ministerioId: string,
    excludedUserId?: string,
  ) {
    const liderancas = await this.prisma.ministerioMembro.findMany({
      where: {
        ministerioId,
        role: {
          in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER],
        },
        membro: {
          tenantId,
          deletedAt: null,
          status: StatusMembro.ATIVO,
          user: {
            is: {
              ativo: true,
            },
          },
        },
      },
      select: {
        membro: {
          select: {
            user: {
              select: {
                id: true,
              },
            },
          },
        },
      },
    });

    return Array.from(
      new Set(
        liderancas
          .map((lideranca) => lideranca.membro.user?.id)
          .filter((userId): userId is string =>
            Boolean(userId && userId !== excludedUserId),
          ),
      ),
    );
  }

  private async notifyLeadershipAboutConfirmationResponse(
    tenantId: string,
    item: {
      membro: { nome: string; nomeExibicao?: string | null };
      funcao?: { nome: string } | null;
      escalaDia: {
        escala: {
          ministerioId: string;
          ministerio: { nome: string };
        };
      };
    },
    statusConfirmacao: StatusConfirmacao,
    actorUserId?: string,
  ) {
    if (
      statusConfirmacao !== StatusConfirmacao.CONFIRMADO &&
      statusConfirmacao !== StatusConfirmacao.RECUSADO
    ) {
      return;
    }

    const userIds = await this.getLeadershipUserIds(
      tenantId,
      item.escalaDia.escala.ministerioId,
      actorUserId,
    );

    if (userIds.length === 0) return;

    const membroNome = this.getMembroDisplayName(item.membro);
    const ministerioNome = item.escalaDia.escala.ministerio.nome;
    const isConfirmado = statusConfirmacao === StatusConfirmacao.CONFIRMADO;
    const titulo = isConfirmado
      ? `${membroNome} confirmou presença`
      : `${membroNome} não poderá servir`;
    const mensagem = isConfirmado
      ? `Escala de ${ministerioNome} atualizada.`
      : `A escala de ${ministerioNome} precisa de atenção.`;

    if (this.notificationDispatch) {
      const timestampMinute = Math.floor(Date.now() / 60000);
      const itemId = (item as any).id || 'item';
      await this.notificationDispatch.createNotification({
        tenantId,
        origem: NotificationOrigin.SYSTEM_AUTOMATION,
        titulo,
        mensagem,
        urlDestino: '/escalas',
        tipoPublico: NotificationAudienceType.SPECIFIC_USERS,
        userIds,
        ministerioId: item.escalaDia.escala.ministerioId,
        idempotencyKey: `tenant:${tenantId}:escala-item:${itemId}:resp:${statusConfirmacao}:${timestampMinute}`,
      });
      return;
    }

    if (statusConfirmacao === StatusConfirmacao.CONFIRMADO) {
      await this.notificationsService.sendToUsers(tenantId, userIds, {
        title: `${membroNome} confirmou presença`,
        body: `Escala de ${ministerioNome} atualizada.`,
        url: '/escalas',
      });
      return;
    }

    await this.notificationsService.sendToUsers(tenantId, userIds, {
      title: `${membroNome} não poderá servir`,
      body: `A escala de ${ministerioNome} precisa de atenção.`,
      url: '/escalas',
    });
  }

  async countPendencias(tenantId: string) {
    return this.prisma.escalaItem.count({
      where: {
        statusConfirmacao: StatusConfirmacao.PENDENTE,
        escalaDia: {
          escala: {
            tenantId,
            status: StatusEscala.PUBLICADA,
          },
        },
      },
    });
  }

  async remove(tenantId: string, id: string, user: JwtPayload) {
    const escala = await this.findOne(tenantId, id, user);

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    await this.prisma.escala.delete({
      where: { id },
    });

    return { message: 'Escala removida com sucesso.' };
  }

  // ─── Gestão de Dias ─────────────────────────────
  async addDia(
    tenantId: string,
    escalaId: string,
    dto: AddEscalaDiaDto,
    user: JwtPayload,
  ) {
    const escala = await this.findOne(tenantId, escalaId, user);
    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    this.assertEscalaAbertaParaEdicao(escala.status);

    if (!dto.eventoId && !dto.data) {
      throw new BadRequestException('Informe a data ou selecione um evento.');
    }

    const evento = dto.eventoId
      ? await this.findEligibleEventForSchedule(
          this.prisma,
          tenantId,
          escala,
          dto.eventoId,
        )
      : null;

    if (dto.eventoId && !evento) {
      throw new BadRequestException(
        'O evento selecionado nÃ£o Ã© elegÃ­vel para esta escala.',
      );
    }

    const last = await this.prisma.escalaDia.findFirst({
      where: { escalaId },
      orderBy: { ordem: 'desc' },
      select: { ordem: true },
    });
    const ordem = (last?.ordem ?? -1) + 1;

    return this.prisma.escalaDia.create({
      data: {
        escalaId,
        data: evento?.dataInicio ?? new Date(dto.data!),
        titulo: evento?.titulo ?? dto.titulo,
        eventoId: evento?.id,
        ordem,
      },
    });
  }

  async updateDiaEvento(
    tenantId: string,
    diaId: string,
    dto: UpdateEscalaDiaEventoDto,
    user: JwtPayload,
  ) {
    const dia = await this.prisma.escalaDia.findFirst({
      where: { id: diaId, escala: { tenantId } },
      include: { escala: true },
    });

    if (!dia) throw new NotFoundException('Dia nÃ£o encontrado.');
    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(dia.escala.ministerioId, user.memberId);
    }
    this.assertEscalaAbertaParaEdicao(dia.escala.status);

    if (!dto.eventoId) {
      return this.prisma.escalaDia.update({
        where: { id: diaId },
        data: { eventoId: null },
      });
    }

    const evento = await this.findEligibleEventForSchedule(
      this.prisma,
      tenantId,
      dia.escala,
      dto.eventoId,
      diaId,
    );

    if (!evento) {
      throw new BadRequestException(
        'O evento selecionado nÃ£o Ã© elegÃ­vel para esta escala.',
      );
    }

    if (
      this.getOperationalDateKey(evento.dataInicio) !==
      this.getEscalaDiaDateKey(dia.data, dia.eventoId)
    ) {
      throw new BadRequestException(
        'O evento selecionado deve ocorrer na mesma data do dia da escala.',
      );
    }

    return this.prisma.escalaDia.update({
      where: { id: diaId },
      data: {
        eventoId: evento.id,
        data: evento.dataInicio,
        titulo: evento.titulo,
      },
      include: {
        evento: {
          select: {
            id: true,
            titulo: true,
            dataInicio: true,
            dataFim: true,
            local: true,
            status: true,
            tipo: true,
          },
        },
      },
    });
  }

  async reorderDias(
    tenantId: string,
    escalaId: string,
    dto: ReorderDiasDto,
    user: JwtPayload,
  ) {
    const escala = await this.findOne(tenantId, escalaId, user);
    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    this.assertEscalaAbertaParaEdicao(escala.status);

    await Promise.all(
      dto.diaIds.map((id, index) =>
        this.prisma.escalaDia.update({ where: { id }, data: { ordem: index } }),
      ),
    );

    return { message: 'Dias reordenados com sucesso.' };
  }

  async removeDia(tenantId: string, diaId: string, user: JwtPayload) {
    const dia = await this.prisma.escalaDia.findUnique({
      where: { id: diaId },
      include: { escala: true },
    });
    if (!dia) throw new NotFoundException('Dia não encontrado.');

    if (dia.escala.tenantId !== tenantId) throw new ForbiddenException();

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(dia.escala.ministerioId, user.memberId);
    }

    this.assertEscalaAbertaParaEdicao(dia.escala.status);

    await this.prisma.escalaDia.delete({ where: { id: diaId } });
    return { message: 'Dia removido com sucesso.' };
  }

  // ─── Gestão de Itens da Escala ─────────────────────────────

  async addMembro(
    tenantId: string,
    diaId: string,
    dto: ManageEscalaItemDto,
    user: JwtPayload,
  ) {
    const dia = await this.prisma.escalaDia.findUnique({
      where: { id: diaId },
      include: {
        escala: {
          include: {
            ministerio: { select: { id: true, nome: true } },
          },
        },
        evento: {
          select: {
            id: true,
            titulo: true,
            dataInicio: true,
            dataFim: true,
          },
        },
      },
    });
    if (!dia) throw new NotFoundException('Dia não encontrado.');

    const escala = dia.escala;

    if (escala.tenantId !== tenantId) {
      throw new NotFoundException('Dia não encontrado.');
    }

    const { start, end } = this.getDateRangeForScheduleDay(dia.data);

    const [accessError, funcao, vinculoMinisterial, itensExistentesNoDia] =
      await Promise.all([
        user.role === Role.BASIC
          ? this.checkMinistryAccess(escala.ministerioId, user.memberId)
              .then(() => null)
              .catch((err: unknown) => err)
          : Promise.resolve(null),
        this.prisma.ministerioFuncao.findFirst({
          where: {
            id: dto.ministerioFuncaoId,
            ministerioId: escala.ministerioId,
          },
          select: {
            id: true,
            nome: true,
            localAtuacao: true,
            segmentos: {
              select: {
                segmento: {
                  select: { id: true, nome: true, ordem: true },
                },
              },
            },
          },
        }),
        this.prisma.ministerioMembro.findUnique({
          where: {
            ministerioId_membroId: {
              ministerioId: escala.ministerioId,
              membroId: dto.membroId,
            },
          },
          select: {
            podeSerEscalado: true,
            membro: {
              select: {
                tenantId: true,
                status: true,
                deletedAt: true,
                nome: true,
                nomeExibicao: true,
              },
            },
            funcoesDisponiveis: { select: { funcaoId: true } },
          },
        }),
        this.prisma.escalaItem.findMany({
          where: {
            membroId: dto.membroId,
            NOT: {
              escalaDiaId: diaId,
              ministerioFuncaoId: dto.ministerioFuncaoId,
            },
            escalaDia: {
              data: {
                gte: start,
                lte: end,
              },
              escala: {
                tenantId,
              },
            },
          },
          select: {
            id: true,
            membroId: true,
            funcao: {
              select: {
                id: true,
                nome: true,
                localAtuacao: true,
                ministerio: { select: { nome: true } },
                segmentos: {
                  select: {
                    segmento: {
                      select: { id: true, nome: true, ordem: true },
                    },
                  },
                },
              },
            },
            escalaDia: {
              select: {
                id: true,
                data: true,
                evento: {
                  select: {
                    id: true,
                    titulo: true,
                    dataInicio: true,
                    dataFim: true,
                  },
                },
                escala: {
                  select: {
                    ministerio: { select: { nome: true } },
                  },
                },
              },
            },
          },
        }),
      ]);

    if (accessError) {
      throw accessError;
    }

    this.assertEscalaAbertaParaEdicao(escala.status);

    if (!funcao)
      throw new BadRequestException(
        'A função selecionada não pertence ao ministério da escala.',
      );
    if (
      !vinculoMinisterial ||
      vinculoMinisterial.membro.tenantId !== tenantId ||
      vinculoMinisterial.membro.status !== StatusMembro.ATIVO ||
      vinculoMinisterial.membro.deletedAt !== null
    ) {
      throw new BadRequestException(
        'O membro selecionado não participa deste ministério.',
      );
    }
    if (!vinculoMinisterial.podeSerEscalado) {
      throw new BadRequestException(
        'O membro selecionado não está disponível para escalas neste ministério.',
      );
    }
    if (
      vinculoMinisterial.funcoesDisponiveis.length > 0 &&
      !vinculoMinisterial.funcoesDisponiveis.some(
        (item) => item.funcaoId === dto.ministerioFuncaoId,
      )
    ) {
      throw new BadRequestException(
        'O membro selecionado não está disponível para esta função.',
      );
    }

    let avisosConfirmadosParaAuditoria: any = null;

    if (itensExistentesNoDia.length > 0) {
      const funcaoIds = Array.from(
        new Set([funcao.id, ...itensExistentesNoDia.map((i) => i.funcao.id)]),
      );

      const [segmentosDoTenant, regrasMatriz] = await Promise.all([
        this.prisma.segmentoCulto.findMany({
          where: { tenantId },
          orderBy: { ordem: 'asc' },
          select: { id: true, nome: true, ordem: true },
        }),
        this.prisma.compatibilidadeFuncao.findMany({
          where: {
            tenantId,
            funcaoAId: { in: funcaoIds },
            funcaoBId: { in: funcaoIds },
          },
          select: {
            funcaoAId: true,
            funcaoBId: true,
            regra: true,
            observacao: true,
          },
        }),
      ]);

      const novaAlocacao: NovaAlocacao = {
        membroId: dto.membroId,
        membroNome: this.getMembroDisplayName(vinculoMinisterial.membro),
        funcao: {
          id: funcao.id,
          nome: funcao.nome,
          ministerioNome:
            (escala as any).ministerio?.nome ?? 'Ministério',
          localAtuacao: funcao.localAtuacao,
          segmentos: (funcao.segmentos ?? []).map((s) => s.segmento),
        },
        evento: dia.evento
          ? {
              id: dia.evento.id,
              dataInicio: dia.evento.dataInicio,
              dataFim: dia.evento.dataFim,
            }
          : null,
      };

      const itensParaValidar: ItemEscalaExistente[] = itensExistentesNoDia.map(
        (item) => ({
          id: item.id,
          membroId: item.membroId,
          membroNome: this.getMembroDisplayName(vinculoMinisterial.membro),
          funcao: {
            id: item.funcao.id,
            nome: item.funcao.nome,
            ministerioNome:
              item.funcao.ministerio?.nome ??
              item.escalaDia.escala?.ministerio?.nome,
            localAtuacao: item.funcao.localAtuacao,
            segmentos: (item.funcao.segmentos ?? []).map((s) => s.segmento),
          },
          evento: item.escalaDia.evento
            ? {
                id: item.escalaDia.evento.id,
                dataInicio: item.escalaDia.evento.dataInicio,
                dataFim: item.escalaDia.evento.dataFim,
              }
            : null,
        }),
      );

      const resultado = validarConflitosEscala({
        novaAlocacao,
        itensExistentes: itensParaValidar,
        regrasMatriz: regrasMatriz.map((r) => ({
          funcaoAId: r.funcaoAId,
          funcaoBId: r.funcaoBId,
          regra: r.regra as 'PERMITIR' | 'AVISAR',
          observacao: r.observacao,
        })),
        segmentosDoTenant,
      });

      if (resultado.bloqueios.length > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: resultado.bloqueios[0].mensagem,
          requerConfirmacao: false,
          conflitos: resultado.conflitos,
        });
      }

      if (resultado.avisos.length > 0 && !dto.confirmarAvisos) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: resultado.avisos[0].mensagem,
          requerConfirmacao: true,
          conflitos: resultado.conflitos,
        });
      }

      if (dto.confirmarAvisos && resultado.avisos.length > 0) {
        avisosConfirmadosParaAuditoria = resultado.avisos;
      }
    }

    const itemSalvo = await this.prisma.escalaItem.upsert({
      where: {
        escalaDiaId_membroId_ministerioFuncaoId: {
          escalaDiaId: dto.escalaDiaId,
          membroId: dto.membroId,
          ministerioFuncaoId: dto.ministerioFuncaoId,
        },
      },
      create: {
        escalaDiaId: dto.escalaDiaId,
        membroId: dto.membroId,
        ministerioFuncaoId: dto.ministerioFuncaoId,
        userId: user.sub,
        observacoes: dto.observacoes,
      },
      update: {
        observacoes: dto.observacoes,
      },
      include: {
        membro: {
          select: {
            id: true,
            nome: true,
            nomeExibicao: true,
            email: true,
            whatsapp: true,
          } as any,
        },
        funcao: true,
      },
    });

    if (avisosConfirmadosParaAuditoria) {
      try {
        await this.prisma.auditLog.create({
          data: {
            tenantId,
            userId: user.sub,
            entidade: 'escalas',
            entidadeId: itemSalvo.id,
            acao: AcaoAuditoria.ATUALIZAR,
            payloadAfter: {
              tipo: 'CONFIRMACAO_AVISOS_CONFLITO',
              avisos: avisosConfirmadosParaAuditoria,
            },
          },
        });
      } catch (err) {
        // auditoria nunca quebra a operação principal
      }
    }

    return itemSalvo;
  }

  async removeMembro(tenantId: string, itemId: string, user: JwtPayload) {
    const item = await this.prisma.escalaItem.findUnique({
      where: { id: itemId },
      include: {
        escalaDia: {
          include: { escala: true },
        },
      },
    });
    if (!item) throw new NotFoundException('Item não encontrado.');

    const escala = item.escalaDia.escala;
    if (escala.tenantId !== tenantId) throw new ForbiddenException();

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    this.assertEscalaAbertaParaEdicao(escala.status);

    await this.prisma.escalaItem.delete({
      where: { id: itemId },
    });

    return { message: 'Membro removido da escala com sucesso.' };
  }

  // ─── Confirmação / Update Status ─────────────────────────────

  async confirmar(
    tenantId: string,
    itemId: string,
    dto: ConfirmarEscalaItemDto,
    user: JwtPayload,
  ) {
    const item = await this.prisma.escalaItem.findUnique({
      where: { id: itemId },
      include: {
        escalaDia: {
          include: {
            escala: {
              include: {
                ministerio: { select: { nome: true } },
              },
            },
          },
        },
        membro: { select: { id: true, nome: true, nomeExibicao: true } },
        funcao: { select: { nome: true } },
      },
    });

    if (!item) {
      throw new NotFoundException('Item de escala não encontrado.');
    }

    const escala = item.escalaDia.escala;

    if (escala.tenantId !== tenantId) throw new ForbiddenException();

    if (escala.status !== StatusEscala.PUBLICADA) {
      throw new BadRequestException(
        'Só é possível confirmar itens de uma escala publicada.',
      );
    }

    // BASIC só pode confirmar a própria escalação
    if (user.role === Role.BASIC && item.membroId !== user.memberId) {
      throw new ForbiddenException(
        'Você só pode confirmar ou recusar a sua própria escalação.',
      );
    }

    if (
      dto.statusConfirmacao !== StatusConfirmacao.CONFIRMADO &&
      dto.statusConfirmacao !== StatusConfirmacao.RECUSADO
    ) {
      throw new BadRequestException(
        'Status de confirmação inválido para autoatendimento.',
      );
    }

    if (
      item.statusConfirmacao === StatusConfirmacao.RECUSADO &&
      dto.statusConfirmacao === StatusConfirmacao.CONFIRMADO
    ) {
      const eventDateKey = item.escalaDia.data.toISOString().slice(0, 10);
      const todayDateKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      if (eventDateKey < todayDateKey) {
        throw new BadRequestException(
          'Não é possível reconfirmar uma escala cuja data já passou.',
        );
      }
    }

    const shouldNotifyLeadership =
      item.statusConfirmacao !== dto.statusConfirmacao &&
      (dto.statusConfirmacao === StatusConfirmacao.CONFIRMADO ||
        dto.statusConfirmacao === StatusConfirmacao.RECUSADO);

    const updated = await this.prisma.escalaItem.update({
      where: { id: itemId },
      data: {
        statusConfirmacao: dto.statusConfirmacao,
        observacoes: dto.observacoes || item.observacoes,
      },
    });

    if (shouldNotifyLeadership) {
      await this.notifyLeadershipAboutConfirmationResponse(
        tenantId,
        item,
        dto.statusConfirmacao,
        user.sub,
      );
    }

    return updated;
  }

  async toggleDiaFuncaoOculta(
    tenantId: string,
    diaId: string,
    dto: ToggleDiaFuncaoOcultaDto,
    user: JwtPayload,
  ) {
    const dia = await this.prisma.escalaDia.findUnique({
      where: { id: diaId },
      include: { escala: true },
    });
    if (!dia) throw new NotFoundException('Dia não encontrado.');
    if (dia.escala.tenantId !== tenantId) throw new ForbiddenException();

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(dia.escala.ministerioId, user.memberId);
    }

    this.assertEscalaAbertaParaEdicao(dia.escala.status);

    if (dto.ocultar) {
      await this.prisma.escalaDiaFuncaoOculta.upsert({
        where: { diaId_funcaoId: { diaId, funcaoId: dto.funcaoId } },
        create: { diaId, funcaoId: dto.funcaoId },
        update: {},
      });
    } else {
      await this.prisma.escalaDiaFuncaoOculta.deleteMany({
        where: { diaId, funcaoId: dto.funcaoId },
      });
    }

    return { diaId, funcaoId: dto.funcaoId, ocultar: dto.ocultar };
  }

  async updateItemStatus(
    tenantId: string,
    itemId: string,
    dto: ConfirmarEscalaItemDto,
    user: JwtPayload,
  ) {
    const item = await this.prisma.escalaItem.findUnique({
      where: { id: itemId },
      include: {
        escalaDia: {
          include: { escala: true },
        },
      },
    });

    if (!item) throw new NotFoundException();

    const escala = item.escalaDia.escala;

    if (escala.tenantId !== tenantId) throw new ForbiddenException();

    if (user.role === Role.BASIC) {
      await this.checkMinistryAccess(escala.ministerioId, user.memberId);
    }

    const previousStatus = item.statusConfirmacao;

    const updated = await this.prisma.escalaItem.update({
      where: { id: itemId },
      data: {
        statusConfirmacao: dto.statusConfirmacao,
        observacoes:
          dto.observacoes !== undefined ? dto.observacoes : item.observacoes,
      },
    });

    if (previousStatus !== dto.statusConfirmacao) {
      try {
        await this.prisma.auditLog.create({
          data: {
            tenantId,
            userId: user.sub,
            entidade: 'escalas',
            entidadeId: item.id,
            acao: AcaoAuditoria.ATUALIZAR,
            payloadAfter: {
              tipo: 'REVERSAO_STATUS_CONFIRMACAO',
              statusAnterior: previousStatus,
              statusNovo: dto.statusConfirmacao,
            },
          },
        });
      } catch (err) {
        // auditoria nunca quebra a operação principal
      }
    }

    return updated;
  }

  async getAgendamentoExportacao(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        autoExportSemanalAtivo: true,
        autoExportSemanalDia: true,
        autoExportSemanalUltimaExecucao: true,
        autoExportMensalAtivo: true,
        autoExportMensalDia: true,
        autoExportMensalUltimaExecucao: true,
      },
    });

    if (!tenant) {
      throw new NotFoundException('Igreja não encontrada.');
    }

    return {
      semanalAtivo: tenant.autoExportSemanalAtivo,
      semanalDia: tenant.autoExportSemanalDia,
      semanalUltimaExecucao: tenant.autoExportSemanalUltimaExecucao,
      mensalAtivo: tenant.autoExportMensalAtivo,
      mensalDia: tenant.autoExportMensalDia,
      mensalUltimaExecucao: tenant.autoExportMensalUltimaExecucao,
    };
  }

  async updateAgendamentoExportacao(
    tenantId: string,
    dto: UpdateAgendamentoExportacaoDto,
  ) {
    const data: Record<string, any> = {};
    if (dto.semanalAtivo !== undefined) data.autoExportSemanalAtivo = dto.semanalAtivo;
    if (dto.semanalDia !== undefined) data.autoExportSemanalDia = dto.semanalDia;
    if (dto.mensalAtivo !== undefined) data.autoExportMensalAtivo = dto.mensalAtivo;
    if (dto.mensalDia !== undefined) data.autoExportMensalDia = dto.mensalDia;

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data,
      select: {
        autoExportSemanalAtivo: true,
        autoExportSemanalDia: true,
        autoExportSemanalUltimaExecucao: true,
        autoExportMensalAtivo: true,
        autoExportMensalDia: true,
        autoExportMensalUltimaExecucao: true,
      },
    });

    return {
      semanalAtivo: updated.autoExportSemanalAtivo,
      semanalDia: updated.autoExportSemanalDia,
      semanalUltimaExecucao: updated.autoExportSemanalUltimaExecucao,
      mensalAtivo: updated.autoExportMensalAtivo,
      mensalDia: updated.autoExportMensalDia,
      mensalUltimaExecucao: updated.autoExportMensalUltimaExecucao,
    };
  }

  async runScheduledExports() {
    const now = new Date();
    const spFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const todayStr = spFormatter.format(now); // YYYY-MM-DD
    const [yearStr, monthStr, dayStr] = todayStr.split('-');
    const ano = Number(yearStr);
    const mes = Number(monthStr);
    const dayOfMonth = Number(dayStr);
    const daysInMonth = new Date(ano, mes, 0).getDate();

    const spDate = new Date(
      now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }),
    );
    const dayOfWeek = spDate.getDay(); // 0=Dom..6=Sab

    const tenants = await this.prisma.tenant.findMany({
      where: {
        ativo: true,
        OR: [
          { autoExportSemanalAtivo: true },
          { autoExportMensalAtivo: true },
        ],
      },
      select: {
        id: true,
        autoExportSemanalAtivo: true,
        autoExportSemanalDia: true,
        autoExportSemanalUltimaExecucao: true,
        autoExportMensalAtivo: true,
        autoExportMensalDia: true,
        autoExportMensalUltimaExecucao: true,
      },
    });

    let processedTenants = 0;
    let enqueuedJobs = 0;

    for (const tenant of tenants) {
      let tenantTouched = false;

      // 1. Modo Semanal (PNG)
      if (
        tenant.autoExportSemanalAtivo &&
        tenant.autoExportSemanalDia === dayOfWeek &&
        (!tenant.autoExportSemanalUltimaExecucao ||
          spFormatter.format(tenant.autoExportSemanalUltimaExecucao) !== todayStr)
      ) {
        const escalas = await this.prisma.client.escala.findMany({
          where: { tenantId: tenant.id, mes, ano, dias: { some: {} } },
          select: { ministerioId: true },
          distinct: ['ministerioId'],
        });

        for (const escala of escalas) {
          await this.prisma.client.documentJob.create({
            data: {
              tenantId: tenant.id,
              tipoDocumento: TipoDocumento.ESCALA_PNG,
              formato: FormatoDocumento.PNG,
              status: StatusDocumentJob.PENDING,
              parametros: {
                mes,
                ano,
                ministerioId: escala.ministerioId,
                autoExport: true,
                modo: 'SEMANAL',
                notificadoEm: null,
              },
            },
          });
          enqueuedJobs += 1;
        }

        await this.prisma.tenant.update({
          where: { id: tenant.id },
          data: { autoExportSemanalUltimaExecucao: now },
        });
        tenantTouched = true;
      }

      // 2. Modo Mensal (PDF)
      if (
        tenant.autoExportMensalAtivo &&
        tenant.autoExportMensalDia === dayOfMonth &&
        (!tenant.autoExportMensalUltimaExecucao ||
          spFormatter.format(tenant.autoExportMensalUltimaExecucao) !== todayStr)
      ) {
        const periodos: Array<{ mes: number; ano: number }> = [{ mes, ano }];
        // Última semana do mês: gera também o próximo mês em PDF
        if (dayOfMonth > daysInMonth - 7) {
          const nextMes = mes === 12 ? 1 : mes + 1;
          const nextAno = mes === 12 ? ano + 1 : ano;
          periodos.push({ mes: nextMes, ano: nextAno });
        }

        for (const periodo of periodos) {
          const escalas = await this.prisma.client.escala.findMany({
            where: {
              tenantId: tenant.id,
              mes: periodo.mes,
              ano: periodo.ano,
              dias: { some: {} },
            },
            select: { ministerioId: true },
            distinct: ['ministerioId'],
          });

          for (const escala of escalas) {
            await this.prisma.client.documentJob.create({
              data: {
                tenantId: tenant.id,
                tipoDocumento: TipoDocumento.ESCALA_PDF,
                formato: FormatoDocumento.PDF,
                status: StatusDocumentJob.PENDING,
                parametros: {
                  mes: periodo.mes,
                  ano: periodo.ano,
                  ministerioId: escala.ministerioId,
                  autoExport: true,
                  modo: 'MENSAL',
                  notificadoEm: null,
                },
              },
            });
            enqueuedJobs += 1;
          }
        }

        await this.prisma.tenant.update({
          where: { id: tenant.id },
          data: { autoExportMensalUltimaExecucao: now },
        });
        tenantTouched = true;
      }

      if (tenantTouched) {
        processedTenants += 1;
      }
    }

    if (enqueuedJobs > 0) {
      this.documentWorkerService?.pollAndProcess().catch(() => undefined);
    }

    return {
      processedTenants,
      enqueuedJobs,
    };
  }

  async notifyLeadersForScheduledExportJob(job: {
    id: string;
    tenantId: string;
    parametros: any;
  }) {
    if (!this.notificationDispatch) return false;
    const params = (job.parametros as Record<string, any>) || {};
    if (!params.autoExport || params.notificadoEm || !params.ministerioId) {
      return false;
    }

    const ministerio = await this.prisma.client.ministerio.findFirst({
      where: { id: params.ministerioId, tenantId: job.tenantId },
      select: { nome: true },
    });
    if (!ministerio) return false;

    const leaderUserIds = await this.getLeadershipUserIds(
      job.tenantId,
      params.ministerioId,
    );
    if (leaderUserIds.length === 0) {
      this.logger.warn(
        `Nenhum líder/vice-líder ativo com usuário vinculado encontrado para ministério=${params.ministerioId} (job=${job.id}).`,
      );
      return false;
    }

    const mesFormatado = String(params.mes).padStart(2, '0');
    const mesAno = `${mesFormatado}/${params.ano}`;
    const isSemanal = params.modo === 'SEMANAL' || (job as any).tipoDocumento === TipoDocumento.ESCALA_PNG;
    const spDayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
    }).format(new Date());
    const semana = params.pagina ?? Math.ceil((Number(spDayStr) || new Date().getDate()) / 7);

    const titulo = isSemanal
      ? 'Escala Semanal (PNG) pronta para compartilhar'
      : 'Escala Mensal (PDF) pronta para compartilhar';
    const mensagem = isSemanal
      ? `A escala semanal de ${ministerio.nome} (Semana ${semana} · ${mesAno}) em PNG foi gerada. Baixe e compartilhe com os membros.`
      : `A escala mensal de ${ministerio.nome} (${mesAno}) em PDF foi gerada. Baixe e compartilhe com os membros.`;

    await this.notificationDispatch.createNotification({
      tenantId: job.tenantId,
      origem: NotificationOrigin.SYSTEM_AUTOMATION,
      titulo,
      mensagem,
      urlDestino: `/escalas/visualizacao?documentoId=${job.id}`,
      tipoPublico: NotificationAudienceType.SPECIFIC_USERS,
      userIds: leaderUserIds,
      ministerioId: params.ministerioId,
      idempotencyKey: `tenant:${job.tenantId}:auto-export-job:${job.id}`,
    });

    this.logger.log(
      `Notificação de exportação agendada enviada para ${leaderUserIds.length} líder(es) do ministério=${params.ministerioId} (job=${job.id}).`,
    );

    await this.prisma.client.documentJob.update({
      where: { id: job.id },
      data: {
        parametros: {
          ...params,
          notificadoEm: new Date().toISOString(),
        },
      },
    });

    return true;
  }

  async executarAgendamentoExportacaoAgora(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        autoExportSemanalAtivo: true,
        autoExportMensalAtivo: true,
      },
    });

    if (!tenant) {
      throw new NotFoundException('Igreja não encontrada.');
    }

    if (!tenant.autoExportSemanalAtivo && !tenant.autoExportMensalAtivo) {
      throw new BadRequestException(
        'Ative ao menos um modo de exportação (Semanal PNG ou Mensal PDF) antes de executar.',
      );
    }

    const now = new Date();
    const spFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const [yearStr, monthStr] = spFormatter.format(now).split('-');
    const ano = Number(yearStr);
    const mes = Number(monthStr);

    const escalas = await this.prisma.client.escala.findMany({
      where: {
        tenantId,
        mes,
        ano,
        dias: { some: {} },
        ministerio: { usaEscalas: true },
      },
      select: { ministerioId: true },
      distinct: ['ministerioId'],
    });

    let enqueuedJobs = 0;

    for (const escala of escalas) {
      if (tenant.autoExportSemanalAtivo) {
        await this.prisma.client.documentJob.create({
          data: {
            tenantId,
            tipoDocumento: TipoDocumento.ESCALA_PNG,
            formato: FormatoDocumento.PNG,
            status: StatusDocumentJob.PENDING,
            parametros: {
              mes,
              ano,
              ministerioId: escala.ministerioId,
              autoExport: true,
              modo: 'SEMANAL',
              notificacaoImediata: true,
              notificadoEm: null,
            },
          },
        });
        enqueuedJobs += 1;
      }

      if (tenant.autoExportMensalAtivo) {
        await this.prisma.client.documentJob.create({
          data: {
            tenantId,
            tipoDocumento: TipoDocumento.ESCALA_PDF,
            formato: FormatoDocumento.PDF,
            status: StatusDocumentJob.PENDING,
            parametros: {
              mes,
              ano,
              ministerioId: escala.ministerioId,
              autoExport: true,
              modo: 'MENSAL',
              notificacaoImediata: true,
              notificadoEm: null,
            },
          },
        });
        enqueuedJobs += 1;
      }
    }

    if (enqueuedJobs > 0) {
      this.documentWorkerService?.pollAndProcess().catch(() => undefined);
    }

    return {
      enqueuedJobs,
      ministeriosCount: escalas.length,
    };
  }

  async downloadDocumentoEscala(
    tenantId: string,
    jobId: string,
    user: JwtPayload,
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    const job = await this.prisma.client.documentJob.findFirst({
      where: {
        id: jobId,
        tenantId,
        tipoDocumento: { in: [TipoDocumento.ESCALA_PDF, TipoDocumento.ESCALA_PNG] },
      },
      select: {
        id: true,
        status: true,
        formato: true,
        storageKey: true,
        fileName: true,
        parametros: true,
      },
    });

    if (!job || job.status !== StatusDocumentJob.COMPLETED || !job.storageKey || !this.storageService) {
      throw new NotFoundException('Arquivo da escala não encontrado ou ainda em processamento.');
    }

    const params = (job.parametros as Record<string, any>) || {};
    if (user.role === Role.BASIC) {
      if (!params.ministerioId) {
        throw new ForbiddenException('Acesso restrito aos líderes do ministério.');
      }
      const leaderUserIds = await this.getLeadershipUserIds(tenantId, params.ministerioId);
      if (!leaderUserIds.includes(user.sub)) {
        throw new ForbiddenException('Acesso restrito aos líderes do ministério.');
      }
    }

    const signedUrl = await this.storageService.createSignedUrl(
      'tenant-documents',
      job.storageKey,
      60,
    );
    const resp = await fetch(signedUrl);
    if (!resp.ok) {
      throw new InternalServerErrorException('Não foi possível baixar o arquivo da escala.');
    }
    const buffer = Buffer.from(await resp.arrayBuffer());
    const isPng = job.formato === FormatoDocumento.PNG;
    return {
      buffer,
      fileName: job.fileName || (isPng ? 'escala.png' : 'escala.pdf'),
      mimeType: isPng ? 'image/png' : 'application/pdf',
    };
  }
}
