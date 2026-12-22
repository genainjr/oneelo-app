import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  InternalServerErrorException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  EventoTipo,
  MinistryRole,
  NotificationAudienceType,
  NotificationAutomationType,
  NotificationOrigin,
  Prisma,
  Role,
  StatusConfirmacao,
  StatusEscala,
  StatusEvento,
  StatusMembro,
  UserStatus,
  StatusDocumentJob,
  TipoDocumento,
  FormatoDocumento,
  Plano,
  StatusInscricaoEvento,
} from '@prisma/client';
import { getPlanCapabilities } from '../../common/utils/tenant-plan';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import {
  getEventBannerPath,
  validateImageUpload,
} from '../../common/storage/image-upload';
import type { Multer } from 'multer';
import { NotificationDispatchService } from '../notifications/services/notification-dispatch.service';
import {
  NotificationAutomationRulesService,
  renderTemplate,
} from '../notifications/services/notification-automation-rules.service';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { DocumentJobsService } from '../documents/document-jobs.service';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import { RenderedDocument } from '../../common/export';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { CreateEventoDto } from './dto/create-evento.dto';
import { EventoMinisterioInputDto } from './dto/evento-ministerio-input.dto';
import { FilterEventosDto } from './dto/filter-eventos.dto';
import { UpdateEventoDto } from './dto/update-evento.dto';
import { CreateEventosEmLoteDto } from './dto/create-eventos-em-lote.dto';
import { EventoOcorrenciaInputDto } from './dto/evento-ocorrencia-input.dto';
import { normalizeSearchText } from '../../common/utils/search-text';
import { performance } from 'node:perf_hooks';
import { ExportEventoDto } from './dto/export-evento.dto';
import {
  NotificarAgendaPublico,
  NotifyAgendaEventoDto,
} from './dto/notify-agenda-evento.dto';
import { EventoDocumentRendererService } from './export/evento-document-renderer.service';
import type { EventoDocumentInput, EventoExportResult } from './export/evento-document.types';

type EventoMinisterioConfig = Pick<
  EventoMinisterioInputDto,
  'ministerioId' | 'requerEscala'
>;

const eventoInclude: Prisma.EventoInclude = {
  ministerios: {
    include: {
      ministerio: {
        select: {
          id: true,
          nome: true,
        },
      },
    },
  },
};

@Injectable()
export class EventosService {
  private readonly logger = new Logger(EventosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    private readonly eventoDocumentRenderer: EventoDocumentRendererService = new EventoDocumentRendererService(),
    @Optional()
    private readonly notificationDispatch?: NotificationDispatchService,
    @Optional()
    private readonly automationRulesService?: NotificationAutomationRulesService,
    @Optional()
    private readonly documentJobsService?: DocumentJobsService,
    @Optional()
    private readonly storageService?: SupabaseStorageService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
  ) {}

  private uniqueIds(ids?: string[]) {
    return [...new Set((ids ?? []).map((id) => id.trim()).filter(Boolean))];
  }

  private getOperationalMonthYear(date: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);

    return {
      ano: Number(parts.find((part) => part.type === 'year')?.value),
      mes: Number(parts.find((part) => part.type === 'month')?.value),
    };
  }

  private normalizeMinisterios(input: {
    ministerios?: EventoMinisterioInputDto[];
    ministerioIds?: string[];
  }): EventoMinisterioConfig[] {
    if (input.ministerios === undefined) {
      return this.uniqueIds(input.ministerioIds).map((ministerioId) => ({
        ministerioId,
        requerEscala: false,
      }));
    }

    const configs = input.ministerios.map((ministerio) => ({
      ministerioId: ministerio.ministerioId.trim(),
      requerEscala: ministerio.requerEscala,
    }));
    const ids = configs.map((ministerio) => ministerio.ministerioId);

    if (ids.some((id) => !id)) {
      throw new BadRequestException(
        'Ministério inválido na configuração do evento.',
      );
    }

    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Não repita o mesmo ministério no evento.');
    }

    return configs;
  }

  private buildDataFimFilter(dataFim: string): Prisma.DateTimeFilter {
    const dateOnlyMatch = dataFim.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!dateOnlyMatch) {
      return { lte: new Date(dataFim) };
    }

    const [, year, month, day] = dateOnlyMatch;
    const nextDay = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(day) + 1),
    );

    return { lt: nextDay };
  }

  private async getMinisterioIdsDoUsuario(tenantId: string, user: JwtPayload) {
    if (!user.memberId) {
      return [];
    }

    const liderancas = await this.prisma.ministerioMembro.findMany({
      where: {
        membroId: user.memberId,
        role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
        ministerio: {
          tenantId,
          ativo: true,
        },
      },
      select: {
        ministerioId: true,
      },
    });

    return [...new Set(liderancas.map((lideranca) => lideranca.ministerioId))];
  }

  private async canManageEvent(
    tenantId: string,
    eventoId: string,
    user: JwtPayload,
  ) {
    if (this.authorization.canManageTenant(user)) {
      return true;
    }

    if (user.role !== Role.BASIC || !user.memberId) {
      return false;
    }

    const evento = await this.prisma.evento.findFirst({
      where: {
        id: eventoId,
        tenantId,
        tipo: { in: [EventoTipo.MINISTERIO, EventoTipo.REUNIAO_INTERNA] },
        ministerios: {
          some: {
            ministerio: {
              tenantId,
              ativo: true,
              membros: {
                some: {
                  membroId: user.memberId,
                  role: {
                    in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER],
                  },
                },
              },
            },
          },
        },
      },
      select: { id: true },
    });

    return Boolean(evento);
  }

  private async validateMinisterios(
    tenantId: string,
    ministeriosConfig: EventoMinisterioConfig[],
    user: JwtPayload,
    tipo: EventoTipo,
  ) {
    const ministerioIds = ministeriosConfig.map((ministerio) => ministerio.ministerioId);
    if (ministerioIds.length === 0) {
      return [];
    }

    const ministerios = await this.prisma.ministerio.findMany({
      where: {
        id: { in: ministerioIds },
        tenantId,
        ativo: true,
      },
      select: { id: true, usaEscalas: true },
    });

    if (ministerios.length !== ministerioIds.length) {
      throw new NotFoundException(
        'Um ou mais ministérios não foram encontrados.',
      );
    }

    const ministeriosSemEscala = ministeriosConfig.filter(
      (config) => config.requerEscala && !ministerios.find((ministerio) => ministerio.id === config.ministerioId)?.usaEscalas,
    );
    if (ministeriosSemEscala.length > 0) {
      throw new BadRequestException('Um ou mais ministérios selecionados não utilizam escalas.');
    }

    if (this.authorization.canManageTenant(user)) {
      return ministerios.map((ministerio) => ministerio.id);
    }

    if (user.role !== Role.BASIC || !user.memberId) {
      throw new ForbiddenException('Acesso negado para manipular este evento.');
    }

    const permitidos = await this.getMinisterioIdsDoUsuario(tenantId, user);
    if (permitidos.length === 0) {
      throw new ForbiddenException(
        'Você não lidera ou auxilia ministérios elegíveis.',
      );
    }

    const invalidos = ministerioIds.filter((id) => !permitidos.includes(id));
    if (invalidos.length > 0) {
      throw new ForbiddenException(
        'Você só pode usar ministérios que lidera ou auxilia.',
      );
    }

    if (tipo === EventoTipo.MINISTERIO && ministerioIds.length === 0) {
      throw new BadRequestException(
        'Evento do tipo ministério exige pelo menos 1 ministério vinculado.',
      );
    }

    if (tipo === EventoTipo.REUNIAO_INTERNA && ministerioIds.length === 0) {
      throw new BadRequestException(
        'Reunião interna exige ao menos 1 ministério para BASIC.',
      );
    }

    return ministerioIds;
  }

  private async prepareCreateContext(
    tenantId: string,
    input: Pick<CreateEventoDto, 'tipo' | 'ministerios' | 'ministerioIds'>,
    user: JwtPayload,
  ) {
    const tipo = input.tipo ?? EventoTipo.GERAL;
    const ministeriosConfig = this.normalizeMinisterios(input);
    const ministerioIds = ministeriosConfig.map(
      (ministerio) => ministerio.ministerioId,
    );

    if (tipo === EventoTipo.MINISTERIO && ministerioIds.length === 0) {
      throw new BadRequestException(
        'Evento do tipo ministério exige pelo menos 1 ministério vinculado.',
      );
    }

    if (user.role === Role.BASIC) {
      if (tipo === EventoTipo.GERAL) {
        throw new ForbiddenException(
          'Usuários BASIC não podem criar eventos gerais.',
        );
      }

      if (!user.memberId) {
        throw new ForbiddenException(
          'Usuário BASIC sem membro vinculado não pode criar eventos.',
        );
      }

      const ministeriosPermitidos = await this.getMinisterioIdsDoUsuario(
        tenantId,
        user,
      );
      if (ministeriosPermitidos.length === 0) {
        throw new ForbiddenException(
          'Você não lidera ou auxilia ministérios elegíveis.',
        );
      }

      if (tipo === EventoTipo.REUNIAO_INTERNA && ministerioIds.length === 0) {
        throw new BadRequestException(
          'Reunião interna exige ao menos um ministério.',
        );
      }

      const invalidos = ministerioIds.filter(
        (id) => !ministeriosPermitidos.includes(id),
      );
      if (invalidos.length > 0) {
        throw new ForbiddenException(
          'Você só pode criar eventos para ministérios que lidera ou auxilia.',
        );
      }
    }

    const ministeriosValidos = await this.validateMinisterios(
      tenantId,
      ministeriosConfig,
      user,
      tipo,
    );

    return { tipo, ministeriosConfig, ministeriosValidos };
  }

  private buildBatchCreateRow(
    tenantId: string,
    dto: Pick<
      CreateEventoDto,
      | 'titulo'
      | 'descricao'
      | 'local'
      | 'status'
      | 'aceitaInscricao'
      | 'permitirInscricaoPublica'
      | 'limiteVagas'
      | 'inscricoesEncerramEm'
      | 'exigirCheckin'
    >,
    ocorrencia: EventoOcorrenciaInputDto,
    context: Awaited<ReturnType<EventosService['prepareCreateContext']>>,
  ): Prisma.EventoCreateManyInput {
    return {
      titulo: dto.titulo.trim(),
      descricao: dto.descricao,
      tipo: context.tipo,
      dataInicio: new Date(ocorrencia.dataInicio),
      dataFim: ocorrencia.dataFim ? new Date(ocorrencia.dataFim) : undefined,
      local: dto.local,
      status: dto.status,
      aceitaInscricao: dto.aceitaInscricao ?? false,
      permitirInscricaoPublica: dto.permitirInscricaoPublica ?? false,
      limiteVagas: dto.limiteVagas ?? null,
      inscricoesEncerramEm: dto.inscricoesEncerramEm
        ? new Date(dto.inscricoesEncerramEm)
        : null,
      exigirCheckin: dto.exigirCheckin ?? false,
      tenantId,
    };
  }

  private async validateRegistrationConfig(
    tenantId: string,
    config: {
      tipo: EventoTipo;
      aceitaInscricao: boolean;
      permitirInscricaoPublica: boolean;
      limiteVagas: number | null;
      inscricoesEncerramEm: Date | string | null;
      dataInicio: Date | string;
    },
    existing?: {
      aceitaInscricao: boolean;
      permitirInscricaoPublica: boolean;
    },
  ) {
    if (config.permitirInscricaoPublica && !config.aceitaInscricao) {
      throw new BadRequestException(
        'Ative a confirmação de presença antes de permitir inscrições públicas.',
      );
    }

    if (config.permitirInscricaoPublica && config.tipo !== EventoTipo.GERAL) {
      throw new BadRequestException(
        'Inscrições públicas no site só são permitidas para eventos do tipo GERAL.',
      );
    }

    if (config.limiteVagas !== null && config.limiteVagas < 1) {
      throw new BadRequestException(
        'O limite de vagas deve ser maior que zero.',
      );
    }

    if (config.inscricoesEncerramEm) {
      const deadline = new Date(config.inscricoesEncerramEm);
      if (Number.isNaN(deadline.getTime())) {
        throw new BadRequestException(
          'Data de encerramento das inscrições inválida.',
        );
      }
    }

    const enablingInternal =
      config.aceitaInscricao && !existing?.aceitaInscricao;
    const enablingPublic =
      config.permitirInscricaoPublica && !existing?.permitirInscricaoPublica;

    if (!enablingInternal && !enablingPublic) {
      return;
    }

    if (this.planEnforcement) {
      if (enablingInternal) {
        await this.planEnforcement.assertFeatureEnabled(
          tenantId,
          'eventRegistrationInternal',
        );
      }
      if (enablingPublic) {
        await this.planEnforcement.assertFeatureEnabled(
          tenantId,
          'eventRegistrationPublic',
        );
      }
      return;
    }

    if (typeof this.prisma.tenant?.findUnique === 'function') {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { plano: true, limiteMembros: true },
      });
      if (tenant) {
        const capabilities = getPlanCapabilities(
          tenant.plano,
          tenant.limiteMembros,
        );
        if (enablingInternal && !capabilities.eventRegistrationInternal) {
          throw new ForbiddenException({
            code: 'PLAN_FEATURE_LOCKED',
            feature: 'eventRegistrationInternal',
            message:
              'Confirmação de presença e inscrições em eventos estão disponíveis a partir do plano Essencial.',
          });
        }
        if (enablingPublic && !capabilities.eventRegistrationPublic) {
          throw new ForbiddenException({
            code: 'PLAN_FEATURE_LOCKED',
            feature: 'eventRegistrationPublic',
            message:
              'Inscrições públicas no site da igreja estão disponíveis no plano Profissional.',
          });
        }
      }
    }
  }

  private getOperationalDateKey(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private validateBatchOccurrences(ocorrencias: EventoOcorrenciaInputDto[]) {
    if (ocorrencias.length < 1 || ocorrencias.length > 200) {
      throw new BadRequestException(
        'O lote deve conter entre 1 e 200 ocorrências.',
      );
    }
    const starts = ocorrencias.map((ocorrencia) => new Date(ocorrencia.dataInicio));
    const timestamps = starts.map((date) => date.getTime());

    if (timestamps.some((timestamp) => !Number.isFinite(timestamp))) {
      throw new BadRequestException('Uma ou mais ocorrências possuem data inválida.');
    }

    if (new Set(timestamps).size !== timestamps.length) {
      throw new BadRequestException(
        'Não repita a mesma data e horário no lote.',
      );
    }

    for (const ocorrencia of ocorrencias) {
      if (!ocorrencia.dataFim) continue;
      const inicio = new Date(ocorrencia.dataInicio);
      const fim = new Date(ocorrencia.dataFim);
      if (!Number.isFinite(fim.getTime())) {
        throw new BadRequestException('Uma ou mais ocorrências possuem data final inválida.');
      }
      if (fim <= inicio) {
        throw new BadRequestException(
          'A hora final deve ser posterior à hora inicial em todas as ocorrências.',
        );
      }
      if (this.getOperationalDateKey(inicio) !== this.getOperationalDateKey(fim)) {
        throw new BadRequestException(
          'Eventos que atravessam a meia-noite não são permitidos no lote.',
        );
      }
    }

    const first = Math.min(...timestamps);
    const last = Math.max(...timestamps);
    const maxWindowMs = 366 * 24 * 60 * 60 * 1000;
    if (last - first > maxWindowMs) {
      throw new BadRequestException(
        'O período do lote não pode ultrapassar 366 dias.',
      );
    }
  }

  private async buildVisibilityWhere(
    tenantId: string,
    query: FilterEventosDto,
    user: JwtPayload,
  ) {
    const where: Prisma.EventoWhereInput = { tenantId };

    if (query.status) {
      where.status = query.status;
    }

    if (query.tipo) {
      where.tipo = query.tipo;
    }

    if (query.ministerioId) {
      where.ministerios = {
        some: {
          ministerioId: query.ministerioId,
        },
      };
    }

    if (query.dataInicio || query.dataFim) {
      where.AND = [];

      if (query.dataInicio) {
        where.AND.push({
          dataInicio: { gte: new Date(query.dataInicio) },
        });
      }

      if (query.dataFim) {
        where.AND.push({
          dataInicio: this.buildDataFimFilter(query.dataFim),
        });
      }
    }

    if (user.role === Role.BASIC) {
      const ministerioIds = await this.getMinisterioIdsDoUsuario(
        tenantId,
        user,
      );

      if (query.scope === 'MANAGE') {
        if (ministerioIds.length === 0) {
          return {
            ...where,
            id: '__no_results__',
          };
        }

        return {
          ...where,
          OR: [
            {
              tipo: EventoTipo.MINISTERIO,
              ministerios: {
                some: {
                  ministerioId: {
                    in: ministerioIds,
                  },
                },
              },
            },
            {
              tipo: EventoTipo.REUNIAO_INTERNA,
              ministerios: {
                some: {
                  ministerioId: {
                    in: ministerioIds,
                  },
                },
              },
            },
          ],
        };
      }

      const visibleScopes: Prisma.EventoWhereInput[] = [
        {
          tipo: {
            in: [EventoTipo.GERAL, EventoTipo.MINISTERIO],
          },
        },
      ];

      if (ministerioIds.length > 0) {
        visibleScopes.push({
          tipo: EventoTipo.REUNIAO_INTERNA,
          ministerios: {
            some: {
              ministerioId: {
                in: ministerioIds,
              },
            },
          },
        });
      }

      return {
        ...where,
        OR: visibleScopes,
      };
    }

    return where;
  }

  private async getEventoPorId(tenantId: string, id: string, user: JwtPayload) {
    const where = await this.buildVisibilityWhere(tenantId, {}, user);
    const evento = await this.prisma.evento.findFirst({
      where: {
        ...where,
        id,
      },
      include: eventoInclude,
    });

    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    return evento;
  }

  async create(tenantId: string, dto: CreateEventoDto, user: JwtPayload) {
    if (dto.dataFim && new Date(dto.dataFim) < new Date(dto.dataInicio)) {
      throw new BadRequestException(
        'Data final não pode ser anterior à data inicial.',
      );
    }

    const context = await this.prepareCreateContext(tenantId, dto, user);

    await this.validateRegistrationConfig(tenantId, {
      tipo: context.tipo,
      aceitaInscricao: dto.aceitaInscricao ?? false,
      permitirInscricaoPublica: dto.permitirInscricaoPublica ?? false,
      limiteVagas: dto.limiteVagas ?? null,
      inscricoesEncerramEm: dto.inscricoesEncerramEm ?? null,
      dataInicio: dto.dataInicio,
    });

    const createdEvento = await this.prisma.evento.create({
      data: {
        titulo: dto.titulo,
        descricao: dto.descricao,
        tipo: context.tipo,
        dataInicio: new Date(dto.dataInicio),
        dataFim: dto.dataFim ? new Date(dto.dataFim) : undefined,
        local: dto.local,
        status: dto.status,
        aceitaInscricao: dto.aceitaInscricao ?? false,
        permitirInscricaoPublica: dto.permitirInscricaoPublica ?? false,
        limiteVagas: dto.limiteVagas ?? null,
        inscricoesEncerramEm: dto.inscricoesEncerramEm
          ? new Date(dto.inscricoesEncerramEm)
          : null,
        exigirCheckin: dto.exigirCheckin ?? false,
        tenantId,
        ministerios: context.ministeriosValidos.length
          ? {
              create: context.ministeriosValidos.map((ministerioId) => {
                const config = context.ministeriosConfig.find(
                  (ministerio) => ministerio.ministerioId === ministerioId,
                );

                return {
                  ministerioId,
                  requerEscala: config?.requerEscala ?? false,
                };
              }),
            }
          : undefined,
      },
      include: eventoInclude,
    });

    await this.scheduleEventReminder(createdEvento);

    if (
      dto.notificarMembros === true &&
      createdEvento.status === StatusEvento.AGENDADO &&
      this.notificationDispatch
    ) {
      await this.dispatchAgendaNotification(
        tenantId,
        createdEvento,
        user,
        NotificarAgendaPublico.ALL_ELIGIBLE,
      );
    }

    return createdEvento;
  }

  async createBatch(
    tenantId: string,
    dto: CreateEventosEmLoteDto,
    user: JwtPayload,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant não identificado.');
    }
    this.validateBatchOccurrences(dto.ocorrencias);
    const context = await this.prepareCreateContext(tenantId, dto, user);
    const orderedOccurrences = [...dto.ocorrencias].sort(
      (a, b) => new Date(a.dataInicio).getTime() - new Date(b.dataInicio).getTime(),
    );
    await this.validateRegistrationConfig(tenantId, {
      tipo: context.tipo,
      aceitaInscricao: dto.aceitaInscricao ?? false,
      permitirInscricaoPublica: dto.permitirInscricaoPublica ?? false,
      limiteVagas: dto.limiteVagas ?? null,
      inscricoesEncerramEm: dto.inscricoesEncerramEm ?? null,
      dataInicio: orderedOccurrences[0].dataInicio,
    });
    const starts = orderedOccurrences.map((item) => new Date(item.dataInicio));
    const normalizedTitle = normalizeSearchText(dto.titulo);
    const existing = await this.prisma.evento.findMany({
      where: { tenantId, dataInicio: { in: starts } },
      select: { titulo: true, dataInicio: true },
    });
    const conflictingDates = existing
      .filter((evento) => normalizeSearchText(evento.titulo) === normalizedTitle)
      .map((evento) => evento.dataInicio.toISOString())
      .sort();

    if (conflictingDates.length > 0) {
      throw new ConflictException({
        message: `Já existem eventos com o mesmo título nestas datas: ${conflictingDates.join(', ')}.`,
        code: 'EVENT_BATCH_CONFLICT',
        conflictingDates,
      });
    }

    const eventos = await this.prisma.$transaction(
      async (tx) => {
        const eventoRows = orderedOccurrences.map((ocorrencia) =>
          this.buildBatchCreateRow(tenantId, dto, ocorrencia, context),
        );
        const createdEventos = await tx.evento.createManyAndReturn({
          data: eventoRows,
        });

        if (context.ministeriosValidos.length > 0 && createdEventos.length > 0) {
          const ministerioRows: Prisma.EventoMinisterioCreateManyInput[] = [];
          for (const createdEvento of createdEventos) {
            for (const ministerioId of context.ministeriosValidos) {
              const config = context.ministeriosConfig.find(
                (ministerio) => ministerio.ministerioId === ministerioId,
              );
              ministerioRows.push({
                eventoId: createdEvento.id,
                ministerioId,
                requerEscala: config?.requerEscala ?? false,
              });
            }
          }
          await tx.eventoMinisterio.createMany({ data: ministerioRows });
        }

        return tx.evento.findMany({
          where: {
            tenantId,
            id: { in: createdEventos.map((evento) => evento.id) },
          },
          orderBy: { dataInicio: 'asc' },
          include: eventoInclude,
        });
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );

    void this.scheduleBatchEventReminders(tenantId, eventos).catch((error) => {
      this.logger.error(
        `Falha ao agendar lembretes em lote para o tenant ${tenantId}`,
        error instanceof Error ? error.stack : String(error),
      );
    });

    return { total: eventos.length, eventos };
  }

  async findAll(tenantId: string, query: FilterEventosDto, user: JwtPayload) {
    const where = await this.buildVisibilityWhere(tenantId, query, user);

    const eventos = await this.prisma.evento.findMany({
      where,
      orderBy: { dataInicio: 'asc' },
      include: eventoInclude,
    });

    return this.enrichEventosWithRegistrationStats(tenantId, eventos, user);
  }

  async findOne(tenantId: string, id: string, user: JwtPayload) {
    const evento = await this.getEventoPorId(tenantId, id, user);
    const [enriched] = await this.enrichEventosWithRegistrationStats(
      tenantId,
      [evento],
      user,
    );
    return enriched ?? evento;
  }

  private async enrichEventosWithRegistrationStats<
    T extends {
      id: string;
      limiteVagas?: number | null;
      ministerios?: Array<{ ministerioId: string }>;
    },
  >(tenantId: string, eventos: T[], user: JwtPayload): Promise<T[]> {
    if (
      eventos.length === 0 ||
      typeof this.prisma.eventoInscricao?.groupBy !== 'function' ||
      typeof this.prisma.eventoInscricao?.findMany !== 'function'
    ) {
      return eventos;
    }

    const eventoIds = eventos.map((e) => e.id);

    const [counts, minhasInscricoes, leaderMinisterioIds] = await Promise.all([
      this.prisma.eventoInscricao.groupBy({
        by: ['eventoId'],
        where: {
          tenantId,
          eventoId: { in: eventoIds },
          status: {
            in: [
              StatusInscricaoEvento.CONFIRMADA,
              StatusInscricaoEvento.PRESENTE,
            ],
          },
        },
        _count: { _all: true },
      }),
      this.prisma.eventoInscricao.findMany({
        where: {
          tenantId,
          eventoId: { in: eventoIds },
          status: {
            in: [
              StatusInscricaoEvento.CONFIRMADA,
              StatusInscricaoEvento.PRESENTE,
            ],
          },
          OR: [
            { userId: user.sub },
            { membro: { user: { id: user.sub } } },
          ],
        },
        select: {
          id: true,
          eventoId: true,
          codigoConfirmacao: true,
          ticketToken: true,
          nome: true,
          origem: true,
          status: true,
          checkedInAt: true,
          createdAt: true,
        },
      }),
      user.role === Role.BASIC
        ? this.getMinisterioIdsDoUsuario(tenantId, user)
        : Promise.resolve<string[]>([]),
    ]);

    const countMap = new Map<string, number>();
    for (const row of counts) {
      countMap.set(row.eventoId, row._count._all);
    }

    const minhaMap = new Map<string, (typeof minhasInscricoes)[number]>();
    for (const row of minhasInscricoes) {
      minhaMap.set(row.eventoId, row);
    }

    const leaderSet = new Set(leaderMinisterioIds);
    const isAdminOrStaff =
      user.role === Role.ADMIN || user.role === Role.STAFF;

    return eventos.map((evento) => {
      const vagasOcupadas = countMap.get(evento.id) ?? 0;
      const limite = evento.limiteVagas ?? null;
      const vagasRestantes =
        limite !== null ? Math.max(0, limite - vagasOcupadas) : null;
      const canManageInscricoes =
        isAdminOrStaff ||
        (evento.ministerios ?? []).some((m) => leaderSet.has(m.ministerioId));

      return {
        ...evento,
        vagasOcupadas,
        vagasRestantes,
        minhaInscricao: minhaMap.get(evento.id) ?? null,
        canManageInscricoes,
      };
    });
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateEventoDto,
    user: JwtPayload,
  ) {
    if (!(await this.canManageEvent(tenantId, id, user))) {
      throw new ForbiddenException('Acesso negado para manipular este evento.');
    }

    const eventoAtual = await this.getEventoPorId(tenantId, id, user);
    const tipo = dto.tipo ?? eventoAtual.tipo;
    const ministeriosFornecidos =
      dto.ministerios !== undefined || dto.ministerioIds !== undefined;
    const ministeriosConfig = ministeriosFornecidos
      ? this.normalizeMinisterios(dto)
      : eventoAtual.ministerios.map((relacao) => ({
          ministerioId: relacao.ministerioId,
          requerEscala: relacao.requerEscala,
        }));
    const ministerioIdsInput = ministeriosConfig.map(
      (ministerio) => ministerio.ministerioId,
    );

    if (
      dto.aceitaInscricao !== undefined ||
      dto.permitirInscricaoPublica !== undefined ||
      dto.limiteVagas !== undefined ||
      dto.inscricoesEncerramEm !== undefined ||
      dto.tipo !== undefined ||
      dto.dataInicio !== undefined
    ) {
      const nextAceitaInscricao =
        dto.aceitaInscricao ?? eventoAtual.aceitaInscricao;
      const nextPermitirPublica =
        dto.permitirInscricaoPublica ?? eventoAtual.permitirInscricaoPublica;
      const nextLimiteVagas =
        dto.limiteVagas !== undefined
          ? dto.limiteVagas
          : eventoAtual.limiteVagas;
      const nextEncerramento =
        dto.inscricoesEncerramEm !== undefined
          ? dto.inscricoesEncerramEm
          : eventoAtual.inscricoesEncerramEm;

      await this.validateRegistrationConfig(
        tenantId,
        {
          tipo,
          aceitaInscricao: nextAceitaInscricao,
          permitirInscricaoPublica: nextPermitirPublica,
          limiteVagas: nextLimiteVagas ?? null,
          inscricoesEncerramEm: nextEncerramento ?? null,
          dataInicio: dto.dataInicio ?? eventoAtual.dataInicio,
        },
        {
          aceitaInscricao: eventoAtual.aceitaInscricao,
          permitirInscricaoPublica: eventoAtual.permitirInscricaoPublica,
        },
      );
    }

    if (
      dto.dataInicio &&
      dto.dataFim &&
      new Date(dto.dataFim) < new Date(dto.dataInicio)
    ) {
      throw new BadRequestException(
        'Data final não pode ser anterior à data inicial.',
      );
    }

    if (user.role === Role.BASIC && tipo === EventoTipo.GERAL) {
      throw new ForbiddenException(
        'Usuários BASIC não podem transformar eventos em gerais.',
      );
    }

    if (tipo === EventoTipo.MINISTERIO && ministerioIdsInput.length === 0) {
      throw new BadRequestException(
        'Evento de ministério exige ao menos um ministério.',
      );
    }

    const ministeriosValidos = await this.validateMinisterios(
      tenantId,
      ministeriosConfig,
      user,
      tipo,
    );

    const updatedEvento = await this.prisma.$transaction(async (tx) => {
      const diasVinculados =
        dto.titulo !== undefined || dto.dataInicio !== undefined
          ? await tx.escalaDia.findMany({
              where: { eventoId: id, escala: { tenantId } },
              select: {
                id: true,
                escala: { select: { mes: true, ano: true } },
              },
            })
          : [];

      const novaDataInicio = dto.dataInicio
        ? new Date(dto.dataInicio)
        : eventoAtual.dataInicio;

      if (dto.dataInicio && diasVinculados.length > 0) {
        const novoPeriodo = this.getOperationalMonthYear(novaDataInicio);
        const mudaDePeriodo = diasVinculados.some(
          (dia) =>
            dia.escala.mes !== novoPeriodo.mes ||
            dia.escala.ano !== novoPeriodo.ano,
        );

        if (mudaDePeriodo) {
          throw new ConflictException(
            'O evento está vinculado a uma escala mensal. Desvincule-o da escala antes de alterar a data para outro mês.',
          );
        }
      }

      await tx.evento.update({
        where: { id },
        data: {
          titulo: dto.titulo,
          descricao: dto.descricao,
          tipo,
          dataInicio: dto.dataInicio ? new Date(dto.dataInicio) : undefined,
          dataFim: dto.dataFim ? new Date(dto.dataFim) : undefined,
          local: dto.local,
          status: dto.status,
          aceitaInscricao: dto.aceitaInscricao,
          permitirInscricaoPublica: dto.permitirInscricaoPublica,
          limiteVagas:
            dto.limiteVagas === undefined ? undefined : dto.limiteVagas,
          inscricoesEncerramEm:
            dto.inscricoesEncerramEm === undefined
              ? undefined
              : dto.inscricoesEncerramEm
                ? new Date(dto.inscricoesEncerramEm)
                : null,
          exigirCheckin: dto.exigirCheckin,
        },
      });

      if (diasVinculados.length > 0) {
        await tx.escalaDia.updateMany({
          where: { id: { in: diasVinculados.map((dia) => dia.id) } },
          data: {
            titulo: dto.titulo,
            data: dto.dataInicio ? novaDataInicio : undefined,
          },
        });
      }

      if (dto.tipo !== undefined || ministeriosFornecidos) {
        await tx.eventoMinisterio.deleteMany({ where: { eventoId: id } });

        if (ministeriosValidos.length > 0) {
          await tx.eventoMinisterio.createMany({
            data: ministeriosValidos.map((ministerioId) => {
              const config = ministeriosConfig.find(
                (ministerio) => ministerio.ministerioId === ministerioId,
              );

              return {
                eventoId: id,
                ministerioId,
                requerEscala: config?.requerEscala ?? false,
              };
            }),
            skipDuplicates: true,
          });
        }
      }

      return tx.evento.findFirst({
        where: { id, tenantId },
        include: eventoInclude,
      });
    });

    if (updatedEvento) {
      if (updatedEvento.status === StatusEvento.CANCELADO) {
        await this.cancelEventReminder(tenantId, id);

        const transitionedToCanceled =
          eventoAtual.status !== StatusEvento.CANCELADO;
        if (
          transitionedToCanceled &&
          dto.notificarMembros !== false &&
          this.isUpcomingOrOngoingEvent(updatedEvento) &&
          this.notificationDispatch
        ) {
          try {
            const effectiveTipo =
              eventoAtual.tipo === EventoTipo.GERAL ||
              updatedEvento.tipo === EventoTipo.GERAL
                ? EventoTipo.GERAL
                : updatedEvento.tipo;
            const recipients = await this.resolveEventCancellationRecipients(
              tenantId,
              {
                id: updatedEvento.id,
                tipo: effectiveTipo,
                ministerios: updatedEvento.ministerios,
              },
              user.sub,
              (eventoAtual.ministerios ?? []).map((m) => m.ministerioId),
            );
            await this.notifyEventCancellation(
              tenantId,
              { ...updatedEvento, tipo: effectiveTipo },
              recipients,
              user.sub,
            );
          } catch (error) {
            this.logger.error(
              `Falha ao notificar cancelamento do evento ${id}: ${
                error instanceof Error ? error.message : String(error)
              }`,
            );
          }
        }
      } else {
        if (dto.dataInicio !== undefined || dto.status === StatusEvento.AGENDADO) {
          await this.rescheduleEventReminder(updatedEvento);
        }

        const dateChanged =
          new Date(eventoAtual.dataInicio).getTime() !==
          new Date(updatedEvento.dataInicio).getTime();
        const locationChanged =
          (eventoAtual.local ?? '').trim() !==
          (updatedEvento.local ?? '').trim();

        if (
          (dateChanged || locationChanged) &&
          this.isUpcomingOrOngoingEvent(updatedEvento) &&
          this.notificationDispatch
        ) {
          await this.notifyRegisteredMembersOnChange(
            tenantId,
            updatedEvento,
            dateChanged,
            locationChanged,
            user.sub,
          );
        }
      }
    }

    return updatedEvento;
  }

  async remove(
    tenantId: string,
    id: string,
    user: JwtPayload,
    notificarMembros = true,
  ) {
    if (!(await this.canManageEvent(tenantId, id, user))) {
      throw new ForbiddenException('Acesso negado para manipular este evento.');
    }

    const evento = await this.getEventoPorId(tenantId, id, user);

    const shouldNotify =
      notificarMembros &&
      evento.status === StatusEvento.AGENDADO &&
      this.isUpcomingOrOngoingEvent(evento);

    let cancellationRecipients: Awaited<
      ReturnType<EventosService['resolveEventCancellationRecipients']>
    > | null = null;
    if (shouldNotify && this.notificationDispatch) {
      try {
        cancellationRecipients = await this.resolveEventCancellationRecipients(
          tenantId,
          evento,
          user.sub,
        );
      } catch (error) {
        this.logger.error(
          `Falha ao resolver destinatários para exclusão do evento ${id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.cancelEventReminder(tenantId, id);

    if (evento.bannerKey && this.storageService) {
      try {
        await this.storageService.deleteObject(
          'tenant-logos',
          evento.bannerKey,
          { ignoreNotFound: true },
        );
      } catch (error) {
        this.logger.warn(
          `Falha ao remover banner do evento ${id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.prisma.evento.delete({ where: { id } });

    if (cancellationRecipients) {
      await this.notifyEventCancellation(
        tenantId,
        evento,
        cancellationRecipients,
        user.sub,
      );
    }

    return { message: 'Evento removido com sucesso.' };
  }

  async uploadBanner(
    tenantId: string,
    id: string,
    file: Multer.File,
    user: JwtPayload,
  ) {
    if (!(await this.canManageEvent(tenantId, id, user))) {
      throw new ForbiddenException('Acesso negado para manipular este evento.');
    }

    validateImageUpload(file, 'banner do evento');
    const evento = await this.getEventoPorId(tenantId, id, user);
    if (!this.storageService) {
      throw new ServiceUnavailableException(
        'Serviço de armazenamento indisponível.',
      );
    }

    const path = getEventBannerPath(tenantId, id, file);
    const url = await this.storageService.uploadPublicObject(
      'tenant-logos',
      path,
      file.buffer,
      file.mimetype,
    );

    if (evento.bannerKey && evento.bannerKey !== path) {
      try {
        await this.storageService.deleteObject(
          'tenant-logos',
          evento.bannerKey,
          { ignoreNotFound: true },
        );
      } catch (error) {
        this.logger.warn(
          `Falha ao limpar banner antigo do evento ${id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.prisma.evento.update({
      where: { id },
      data: {
        bannerUrl: url,
        bannerKey: path,
      },
    });

    return {
      bannerUrl: url,
      bannerKey: path,
    };
  }

  async removeBanner(tenantId: string, id: string, user: JwtPayload) {
    if (!(await this.canManageEvent(tenantId, id, user))) {
      throw new ForbiddenException('Acesso negado para manipular este evento.');
    }

    const evento = await this.getEventoPorId(tenantId, id, user);
    if (evento.bannerKey && this.storageService) {
      try {
        await this.storageService.deleteObject(
          'tenant-logos',
          evento.bannerKey,
          { ignoreNotFound: true },
        );
      } catch (error) {
        this.logger.warn(
          `Falha ao remover banner do evento ${id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.prisma.evento.update({
      where: { id },
      data: {
        bannerUrl: null,
        bannerKey: null,
      },
    });

    return { message: 'Banner removido com sucesso.' };
  }

  async notificarAgendaEvento(
    tenantId: string,
    id: string,
    user: JwtPayload,
    dto?: NotifyAgendaEventoDto,
  ) {
    if (!(await this.canManageEvent(tenantId, id, user))) {
      throw new ForbiddenException('Acesso negado para divulgar este evento.');
    }

    const evento = await this.getEventoPorId(tenantId, id, user);

    if (evento.status !== StatusEvento.AGENDADO) {
      throw new BadRequestException(
        'Apenas eventos agendados podem ser divulgados para a agenda.',
      );
    }

    if (!this.notificationDispatch) {
      throw new ServiceUnavailableException(
        'Serviço de notificações indisponível no momento.',
      );
    }

    const publicoAlvo = dto?.publicoAlvo ?? NotificarAgendaPublico.ALL_ELIGIBLE;
    if (
      publicoAlvo !== NotificarAgendaPublico.ALL_ELIGIBLE &&
      !evento.aceitaInscricao
    ) {
      throw new BadRequestException(
        'Segmentação por inscritos disponível apenas para eventos com inscrição habilitada.',
      );
    }

    return this.dispatchAgendaNotification(tenantId, evento, user, publicoAlvo);
  }

  private async resolveEligibleAgendaUsers(
    tenantId: string,
    evento: {
      tipo: EventoTipo;
      ministerios?: Array<{ ministerioId: string }>;
    },
  ): Promise<Array<{ userId: string; memberId: string | null }>> {
    if (evento.tipo === EventoTipo.GERAL) {
      const users = await this.prisma.user.findMany({
        where: {
          tenantId,
          ativo: true,
          status: UserStatus.ACTIVE,
        },
        select: { id: true, memberId: true },
      });
      return users.map((u) => ({ userId: u.id, memberId: u.memberId ?? null }));
    }

    const ministerioIds = (evento.ministerios ?? []).map((m) => m.ministerioId);
    if (ministerioIds.length > 0) {
      const members = await this.prisma.ministerioMembro.findMany({
        where: {
          ministerioId: { in: ministerioIds },
          ministerio: { tenantId, ativo: true },
          membro: {
            deletedAt: null,
            status: StatusMembro.ATIVO,
            user: {
              tenantId,
              ativo: true,
              status: UserStatus.ACTIVE,
            },
          },
        },
        select: {
          membroId: true,
          membro: {
            select: {
              user: {
                select: { id: true },
              },
            },
          },
        },
      });

      const byUserId = new Map<string, { userId: string; memberId: string | null }>();
      for (const m of members) {
        const uid = m.membro?.user?.id;
        if (uid && !byUserId.has(uid)) {
          byUserId.set(uid, { userId: uid, memberId: m.membroId ?? null });
        }
      }
      return Array.from(byUserId.values());
    }

    if (evento.tipo === EventoTipo.REUNIAO_INTERNA) {
      const adminsAndStaff = await this.prisma.user.findMany({
        where: {
          tenantId,
          ativo: true,
          status: UserStatus.ACTIVE,
          role: { in: [Role.ADMIN, Role.STAFF] },
        },
        select: { id: true, memberId: true },
      });
      return adminsAndStaff.map((u) => ({
        userId: u.id,
        memberId: u.memberId ?? null,
      }));
    }

    return [];
  }

  private async dispatchAgendaNotification(
    tenantId: string,
    evento: {
      id: string;
      titulo: string;
      tipo: EventoTipo;
      dataInicio: Date;
      local?: string | null;
      aceitaInscricao?: boolean;
      ministerios?: Array<{ ministerioId: string }>;
    },
    user: JwtPayload,
    publicoAlvo: NotificarAgendaPublico = NotificarAgendaPublico.ALL_ELIGIBLE,
  ): Promise<{
    message: string;
    notificationId: string | null;
    recipientsCount?: number;
  }> {
    if (!this.notificationDispatch) {
      return {
        message: 'Serviço de notificações indisponível no momento.',
        notificationId: null,
        recipientsCount: 0,
      };
    }

    const dataInicioDate = new Date(evento.dataInicio);
    const dataFormatada = new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'America/Sao_Paulo',
    }).format(dataInicioDate);
    const horarioFormatado = new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    }).format(dataInicioDate);

    const localSuffix = evento.local ? ` Local: ${evento.local}.` : '';
    const isGeral = evento.tipo === EventoTipo.GERAL;
    const ministerioIds = (evento.ministerios ?? []).map((m) => m.ministerioId);

    let targetUserIds: string[] | undefined;
    let tipoPublico: NotificationAudienceType;
    let ministerioId: string | null = null;

    if (
      evento.aceitaInscricao &&
      (publicoAlvo === NotificarAgendaPublico.NOT_REGISTERED ||
        publicoAlvo === NotificarAgendaPublico.REGISTERED)
    ) {
      const activeRegistrations =
        typeof this.prisma.eventoInscricao?.findMany === 'function'
          ? await this.prisma.eventoInscricao.findMany({
              where: {
                tenantId,
                eventoId: evento.id,
                status: {
                  in: [
                    StatusInscricaoEvento.CONFIRMADA,
                    StatusInscricaoEvento.PRESENTE,
                  ],
                },
              },
              select: {
                userId: true,
                membroId: true,
                membro: {
                  select: {
                    user: {
                      select: { id: true, ativo: true, status: true },
                    },
                  },
                },
              },
            })
          : [];

      const registeredUserIds = new Set<string>();
      const registeredMembroIds = new Set<string>();

      for (const reg of activeRegistrations) {
        if (reg.membroId) {
          registeredMembroIds.add(reg.membroId);
        }
        if (reg.userId) {
          registeredUserIds.add(reg.userId);
        }
        if (
          reg.membro?.user?.id &&
          reg.membro.user.ativo &&
          reg.membro.user.status === UserStatus.ACTIVE
        ) {
          registeredUserIds.add(reg.membro.user.id);
        }
      }

      if (publicoAlvo === NotificarAgendaPublico.NOT_REGISTERED) {
        const eligibleUsers = await this.resolveEligibleAgendaUsers(
          tenantId,
          evento,
        );
        targetUserIds = eligibleUsers
          .filter(
            (u) =>
              !registeredUserIds.has(u.userId) &&
              (!u.memberId || !registeredMembroIds.has(u.memberId)),
          )
          .map((u) => u.userId);
      } else {
        targetUserIds = Array.from(registeredUserIds);
      }

      if (targetUserIds.length === 0) {
        return {
          message:
            publicoAlvo === NotificarAgendaPublico.REGISTERED
              ? 'Nenhum participante com acesso ao app está inscrito neste evento.'
              : 'Todos os membros elegíveis com acesso ao app já estão inscritos.',
          notificationId: null,
          recipientsCount: 0,
        };
      }

      tipoPublico = NotificationAudienceType.SPECIFIC_USERS;
      ministerioId = !isGeral && ministerioIds.length === 1 ? ministerioIds[0] : null;
    } else if (isGeral) {
      tipoPublico = NotificationAudienceType.ALL_MEMBERS;
      targetUserIds = undefined;
    } else {
      const eligibleUsers = await this.resolveEligibleAgendaUsers(
        tenantId,
        evento,
      );
      targetUserIds = eligibleUsers.map((u) => u.userId);

      if (targetUserIds.length === 0) {
        return {
          message: 'Nenhum membro elegível com acesso ao app encontrado para este evento.',
          notificationId: null,
          recipientsCount: 0,
        };
      }

      const isSingleMinistry = ministerioIds.length === 1;
      tipoPublico = isSingleMinistry
        ? NotificationAudienceType.MINISTRY
        : NotificationAudienceType.SPECIFIC_USERS;
      ministerioId = isSingleMinistry ? ministerioIds[0] : null;
    }

    let titulo: string;
    let mensagem: string;
    let urlDestino: string;

    if (!evento.aceitaInscricao) {
      titulo = `📅 Adicione à agenda: ${evento.titulo}`;
      mensagem = `O evento "${evento.titulo}" acontecerá em ${dataFormatada} às ${horarioFormatado}.${localSuffix} Toque para adicionar à sua agenda!`;
      urlDestino = `/agenda/visualizacao?addCalendarEvento=${evento.id}`;
    } else if (publicoAlvo === NotificarAgendaPublico.NOT_REGISTERED) {
      titulo = `🎟️ Garanta sua vaga: ${evento.titulo}`;
      mensagem = `Você ainda não confirmou presença em "${evento.titulo}" (${dataFormatada} às ${horarioFormatado}).${localSuffix} Toque para confirmar!`;
      urlDestino = `/agenda/visualizacao?eventoId=${evento.id}`;
    } else if (publicoAlvo === NotificarAgendaPublico.REGISTERED) {
      titulo = `🔔 Lembrete do evento: ${evento.titulo}`;
      mensagem = `Sua presença está confirmada em "${evento.titulo}" em ${dataFormatada} às ${horarioFormatado}.${localSuffix} Toque para ver seu ingresso e detalhes.`;
      urlDestino = `/agenda/visualizacao?eventoId=${evento.id}`;
    } else {
      titulo = `🎟️ Confirme sua presença: ${evento.titulo}`;
      mensagem = `O evento "${evento.titulo}" acontecerá em ${dataFormatada} às ${horarioFormatado}.${localSuffix} Toque para confirmar sua presença e adicionar à agenda.`;
      urlDestino = `/agenda/visualizacao?eventoId=${evento.id}`;
    }

    const cooldownBucket = Math.floor(Date.now() / (15 * 60 * 1000));
    const idempotencyKey = `tenant:${tenantId}:evento:${evento.id}:notificar-agenda:${publicoAlvo}:${cooldownBucket}`;

    const notification = await this.notificationDispatch.createNotification({
      tenantId,
      titulo,
      mensagem,
      urlDestino,
      origem: isGeral
        ? NotificationOrigin.COMMUNICATION_GENERAL
        : NotificationOrigin.COMMUNICATION_MINISTRY,
      tipoPublico,
      ministerioId,
      criadoPorId: user.sub,
      idempotencyKey,
      userIds: targetUserIds,
    });

    const computedCount =
      notification?.destinatarios?.length ?? targetUserIds?.length;

    return {
      message: !evento.aceitaInscricao
        ? 'Convite para adicionar o evento à agenda enviado com sucesso.'
        : 'Notificação enviada com sucesso.',
      notificationId: notification?.id ?? null,
      ...(computedCount !== undefined ? { recipientsCount: computedCount } : {}),
    };
  }

  async exportar(
    tenantId: string,
    query: ExportEventoDto,
    user: JwtPayload,
    ifNoneMatch?: string,
  ): Promise<EventoExportResult> {
    const queryStartedAt = performance.now();
    const eventos = await this.findAll(tenantId, query, user);
    if (eventos.length === 0) {
      throw new NotFoundException(
        'Nenhum evento encontrado para os filtros informados.',
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { nome: true, logoUrl: true },
    });
    if (!tenant) {
      throw new NotFoundException('Organização não encontrada.');
    }

    const input: EventoDocumentInput = {
      organizationName: tenant.nome,
      logoUrl: tenant.logoUrl,
      periodo: {
        dataInicio: query.dataInicio,
        dataFim: query.dataFim,
      },
      eventos: eventos.map((evento) => ({
        id: evento.id,
        titulo: evento.titulo,
        tipo: evento.tipo,
        status: evento.status,
        dataInicio: evento.dataInicio,
        dataFim: evento.dataFim,
        local: evento.local,
        descricao: evento.descricao,
        ministerios: (evento.ministerios || []).map((m: any) => ({
          id: m.ministerio.id,
          nome: m.ministerio.nome,
        })),
      })),
    };
    const queryMs = Math.round(performance.now() - queryStartedAt);

    try {
      const document = await this.eventoDocumentRenderer.renderExport(
        input,
        query.formato,
        query.pagina ?? 1,
        { ifNoneMatch, queryMs },
      );

      if (
        document &&
        document.kind === 'single' &&
        !document.notModified &&
        this.documentJobsService &&
        this.storageService
      ) {
        this.persistExportDocument(tenantId, user.sub, query, document).catch((err) =>
          this.logger.warn(`Falha ao registrar evento na Central de Documentos: ${err?.message}`),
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
        'Não foi possível gerar a exportação dos eventos.',
      );
    }
  }

  private async persistExportDocument(
    tenantId: string,
    userId: string,
    query: ExportEventoDto,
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
    const tipoDocumento = query.formato === 'png' ? TipoDocumento.AGENDA_PNG : TipoDocumento.AGENDA_PDF;
    const formato = query.formato === 'png' ? FormatoDocumento.PNG : FormatoDocumento.PDF;

    const storagePath = `tenants/${tenantId}/documents/events/event-${cleanEtag || Date.now()}.${ext}`;

    // Limpa versões anteriores dessa mesma agenda para não acumular arquivos órfãos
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
        if (
          p.dataInicio === query.dataInicio &&
          p.dataFim === query.dataFim &&
          p.ministerioId === query.ministerioId
        ) {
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
        dataInicio: query.dataInicio,
        dataFim: query.dataFim,
        ministerioId: query.ministerioId,
        pagina: query.pagina,
      },
      storageKey: storagePath,
      fileName: document.fileName,
      fileSize: document.buffer.byteLength,
    });
  }

  private getEventReminderIdempotencyKey(tenantId: string, eventoId: string): string {
    return `tenant:${tenantId}:evento:${eventoId}:reminder-2h`;
  }

  private async getEventReminderRule(tenantId: string) {
    return (
      (await this.automationRulesService?.getRuleByType(
        tenantId,
        NotificationAutomationType.EVENT_REMINDER_BEFORE,
      )) ?? {
        ativo: true,
        horario: null,
        antecedenciaHoras: 2,
        titulo: 'Evento em {antecedencia}',
        mensagem: '{evento} começa às {horario}. Esperamos você!',
      }
    );
  }

  private async getMinistryReminderTargetUserIds(
    tenantId: string,
    ministerioIds: string[],
  ): Promise<string[] | undefined> {
    if (ministerioIds.length === 0) {
      return undefined;
    }

    const members = await this.prisma.ministerioMembro.findMany({
      where: {
        ministerioId: { in: ministerioIds },
        membro: {
          deletedAt: null,
          status: StatusMembro.ATIVO,
          user: {
            tenantId,
            ativo: true,
            status: UserStatus.ACTIVE,
          },
        },
      },
      select: {
        membro: {
          select: {
            user: {
              select: { id: true },
            },
          },
        },
      },
    });

    return Array.from(
      new Set(
        members
          .map((m) => m.membro?.user?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
  }

  private async dispatchEventReminder(
    evento: {
      id: string;
      tenantId: string;
      titulo: string;
      tipo: EventoTipo;
      dataInicio: Date;
      ministerios?: Array<{ ministerioId: string }>;
    },
    rule: {
      antecedenciaHoras: number | null;
      titulo: string;
      mensagem: string;
    },
    targetUserIds?: string[],
  ) {
    if (!this.notificationDispatch) return;

    const dataInicioDate = new Date(evento.dataInicio);
    const now = new Date();
    const leadHours = rule.antecedenciaHoras ?? 2;
    const scheduledAt = new Date(
      dataInicioDate.getTime() - leadHours * 60 * 60 * 1000,
    );
    const effectiveScheduledAt =
      scheduledAt.getTime() < now.getTime() ? now : scheduledAt;

    const horario = new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    }).format(dataInicioDate);

    const leadHoursText = leadHours === 1 ? '1 hora' : `${leadHours} horas`;
    const title = renderTemplate(rule.titulo, {
      evento: evento.titulo,
      horario,
      antecedencia: leadHoursText,
    });
    const message = renderTemplate(rule.mensagem, {
      evento: evento.titulo,
      horario,
      antecedencia: leadHoursText,
    });

    const idempotencyKey = this.getEventReminderIdempotencyKey(
      evento.tenantId,
      evento.id,
    );

    await this.notificationDispatch.createNotification({
      tenantId: evento.tenantId,
      titulo: title,
      mensagem: message,
      urlDestino: `/agenda/visualizacao?addCalendarEvento=${evento.id}`,
      origem: NotificationOrigin.SYSTEM_AUTOMATION,
      tipoPublico:
        evento.tipo === EventoTipo.GERAL
          ? NotificationAudienceType.ALL_MEMBERS
          : NotificationAudienceType.MINISTRY,
      ministerioId: evento.ministerios?.[0]?.ministerioId ?? null,
      scheduledAt: effectiveScheduledAt,
      idempotencyKey,
      userIds: targetUserIds,
    });
  }

  private isEligibleForReminder(evento: {
    status: StatusEvento;
    tipo: EventoTipo;
    dataInicio: Date;
  }) {
    if (evento.status !== StatusEvento.AGENDADO) return false;
    if (evento.tipo !== EventoTipo.GERAL && evento.tipo !== EventoTipo.MINISTERIO) {
      return false;
    }
    return new Date(evento.dataInicio).getTime() > Date.now();
  }

  private async scheduleEventReminder(evento: {
    id: string;
    tenantId: string;
    titulo: string;
    tipo: EventoTipo;
    dataInicio: Date;
    status: StatusEvento;
    ministerios?: Array<{ ministerioId: string }>;
  }) {
    if (!this.notificationDispatch) return;
    if (!this.isEligibleForReminder(evento)) return;

    const rule = await this.getEventReminderRule(evento.tenantId);
    if (!rule.ativo) return;

    const targetUserIds =
      evento.tipo === EventoTipo.MINISTERIO
        ? await this.getMinistryReminderTargetUserIds(
            evento.tenantId,
            (evento.ministerios ?? []).map((m) => m.ministerioId),
          )
        : undefined;

    await this.dispatchEventReminder(evento, rule, targetUserIds);
  }

  private async scheduleBatchEventReminders(
    tenantId: string,
    eventos: Array<{
      id: string;
      tenantId: string;
      titulo: string;
      tipo: EventoTipo;
      dataInicio: Date;
      status: StatusEvento;
      ministerios?: Array<{ ministerioId: string }>;
    }>,
  ) {
    if (!this.notificationDispatch) return;

    const eligible = eventos.filter((evento) => this.isEligibleForReminder(evento));
    if (eligible.length === 0) return;

    const rule = await this.getEventReminderRule(tenantId);
    if (!rule.ativo) return;

    const first = eligible[0];
    const targetUserIds =
      first.tipo === EventoTipo.MINISTERIO
        ? await this.getMinistryReminderTargetUserIds(
            tenantId,
            (first.ministerios ?? []).map((m) => m.ministerioId),
          )
        : undefined;

    const results = await Promise.allSettled(
      eligible.map((evento) =>
        this.dispatchEventReminder(evento, rule, targetUserIds),
      ),
    );

    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(
          `Falha ao agendar lembrete de evento em lote para o tenant ${tenantId}`,
          result.reason instanceof Error
            ? result.reason.stack
            : String(result.reason),
        );
      }
    }
  }

  private async rescheduleEventReminder(evento: {
    id: string;
    tenantId: string;
    titulo: string;
    tipo: EventoTipo;
    dataInicio: Date;
    status: StatusEvento;
    ministerios?: Array<{ ministerioId: string }>;
  }) {
    if (!this.notificationDispatch || !this.prisma.notification) return;

    const rule = (await this.automationRulesService?.getRuleByType(
      evento.tenantId,
      NotificationAutomationType.EVENT_REMINDER_BEFORE,
    )) ?? {
      ativo: true,
      horario: null,
      antecedenciaHoras: 2,
      titulo: 'Evento em {antecedencia}',
      mensagem: '{evento} começa às {horario}. Esperamos você!',
    };

    if (!rule.ativo) {
      await this.cancelEventReminder(evento.tenantId, evento.id);
      return;
    }

    const idempotencyKey = this.getEventReminderIdempotencyKey(evento.tenantId, evento.id);
    const existing = await this.prisma.notification.findUnique({
      where: { idempotencyKey },
    });

    if (existing) {
      const leadHours = rule.antecedenciaHoras ?? 2;
      const dataInicioDate = new Date(evento.dataInicio);
      const newScheduledAt = new Date(dataInicioDate.getTime() - leadHours * 60 * 60 * 1000);
      await this.notificationDispatch.rescheduleNotification(
        existing.id,
        evento.tenantId,
        newScheduledAt < new Date() ? new Date() : newScheduledAt,
      );
    } else {
      await this.scheduleEventReminder(evento);
    }
  }

  private isUpcomingOrOngoingEvent(evento: {
    dataInicio: Date;
    dataFim?: Date | null;
  }): boolean {
    const endOrStart = new Date(evento.dataFim ?? evento.dataInicio);
    return endOrStart.getTime() > Date.now();
  }

  private async resolveEventCancellationRecipients(
    tenantId: string,
    evento: {
      id: string;
      tipo: EventoTipo;
      ministerios?: Array<{ ministerioId: string }>;
    },
    actorUserId: string,
    extraMinistryIds: string[] = [],
  ): Promise<{
    scheduledUserIds: string[];
    generalUserIds: string[];
    uniqueMinistryIds: string[];
  }> {
    const uniqueMinistryIds = this.uniqueIds([
      ...(evento.ministerios ?? []).map((m) => m.ministerioId),
      ...extraMinistryIds,
    ]);

    // 1. Voluntários escalados diretamente no evento (escala PUBLICADA, sem RECUSADO)
    const scheduledSet = new Set<string>();
    if (this.prisma.escalaDia?.findMany) {
      const escalaDias = await this.prisma.escalaDia.findMany({
        where: {
          eventoId: evento.id,
          escala: {
            tenantId,
            status: StatusEscala.PUBLICADA,
          },
        },
        select: {
          itens: {
            where: {
              statusConfirmacao: { not: StatusConfirmacao.RECUSADO },
              membro: {
                tenantId,
                deletedAt: null,
                status: StatusMembro.ATIVO,
                user: {
                  is: {
                    tenantId,
                    ativo: true,
                    status: UserStatus.ACTIVE,
                  },
                },
              },
            },
            select: {
              membro: {
                select: {
                  user: {
                    select: { id: true },
                  },
                },
              },
            },
          },
        },
      });

      for (const dia of escalaDias) {
        for (const item of dia.itens ?? []) {
          const uid = item.membro?.user?.id;
          if (uid && uid !== actorUserId) {
            scheduledSet.add(uid);
          }
        }
      }
    }

    // 2. Demais destinatários conforme o tipo do evento (excluindo autor e quem já está escalado)
    const generalSet = new Set<string>();

    if (evento.tipo === EventoTipo.GERAL) {
      if (this.prisma.user?.findMany) {
        const activeUsers = await this.prisma.user.findMany({
          where: {
            tenantId,
            ativo: true,
            status: UserStatus.ACTIVE,
          },
          select: { id: true },
        });

        for (const u of activeUsers) {
          if (u.id && u.id !== actorUserId && !scheduledSet.has(u.id)) {
            generalSet.add(u.id);
          }
        }
      }
    } else if (uniqueMinistryIds.length > 0) {
      const members = await this.prisma.ministerioMembro.findMany({
        where: {
          ministerioId: { in: uniqueMinistryIds },
          ministerio: { tenantId, ativo: true },
          membro: {
            tenantId,
            deletedAt: null,
            status: StatusMembro.ATIVO,
            user: {
              is: {
                tenantId,
                ativo: true,
                status: UserStatus.ACTIVE,
              },
            },
          },
        },
        select: {
          membro: {
            select: {
              user: {
                select: { id: true },
              },
            },
          },
        },
      });

      for (const m of members) {
        const uid = m.membro?.user?.id;
        if (uid && uid !== actorUserId && !scheduledSet.has(uid)) {
          generalSet.add(uid);
        }
      }
    } else if (evento.tipo === EventoTipo.REUNIAO_INTERNA) {
      // Reunião interna sem ministério vinculado: visível para ADMIN e STAFF ativos
      if (this.prisma.user?.findMany) {
        const leaders = await this.prisma.user.findMany({
          where: {
            tenantId,
            ativo: true,
            status: UserStatus.ACTIVE,
            role: { in: [Role.ADMIN, Role.STAFF] },
          },
          select: { id: true },
        });

        for (const u of leaders) {
          if (u.id && u.id !== actorUserId && !scheduledSet.has(u.id)) {
            generalSet.add(u.id);
          }
        }
      }
    }

    return {
      scheduledUserIds: Array.from(scheduledSet),
      generalUserIds: Array.from(generalSet),
      uniqueMinistryIds,
    };
  }

  private async notifyEventCancellation(
    tenantId: string,
    evento: {
      id: string;
      titulo: string;
      tipo: EventoTipo;
      dataInicio: Date;
      local?: string | null;
    },
    recipients: {
      scheduledUserIds: string[];
      generalUserIds: string[];
      uniqueMinistryIds: string[];
    },
    actorUserId: string,
  ) {
    if (!this.notificationDispatch) return;
    const { scheduledUserIds, generalUserIds, uniqueMinistryIds } = recipients;
    if (scheduledUserIds.length === 0 && generalUserIds.length === 0) return;

    try {
      const dataInicioDate = new Date(evento.dataInicio);
      const dataFormatada = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'America/Sao_Paulo',
      }).format(dataInicioDate);
      const horarioFormatado = new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(dataInicioDate);
      const localSuffix = evento.local ? ` (${evento.local})` : '';
      const cooldownBucket = Math.floor(Date.now() / (5 * 60 * 1000));
      const now = new Date();

      if (scheduledUserIds.length > 0) {
        await this.notificationDispatch.createNotification({
          tenantId,
          titulo: `Evento cancelado (sua escala): ${evento.titulo}`,
          mensagem: `O evento "${evento.titulo}" em que você estava escalado(a) para ${dataFormatada} às ${horarioFormatado}${localSuffix} foi cancelado. Caso tenha salvo na sua agenda pessoal, lembre-se de removê-lo.`,
          urlDestino: '/minhas-escalas',
          origem: NotificationOrigin.SYSTEM_AUTOMATION,
          tipoPublico: NotificationAudienceType.SPECIFIC_USERS,
          ministerioId: null,
          scheduledAt: now,
          idempotencyKey: `tenant:${tenantId}:evento:${evento.id}:cancelled-scheduled:${cooldownBucket}`,
          criadoPorId: actorUserId,
          userIds: scheduledUserIds,
          ignorePreferences: true,
        });
      }

      if (generalUserIds.length > 0) {
        const isSingleMinistry =
          evento.tipo !== EventoTipo.GERAL && uniqueMinistryIds.length === 1;
        const tipoPublico =
          evento.tipo === EventoTipo.GERAL
            ? NotificationAudienceType.ALL_MEMBERS
            : isSingleMinistry
              ? NotificationAudienceType.MINISTRY
              : NotificationAudienceType.SPECIFIC_USERS;

        await this.notificationDispatch.createNotification({
          tenantId,
          titulo: `Evento cancelado: ${evento.titulo}`,
          mensagem: `O evento "${evento.titulo}" previsto para ${dataFormatada} às ${horarioFormatado}${localSuffix} foi cancelado. Caso tenha salvo na sua agenda pessoal, lembre-se de removê-lo.`,
          urlDestino: '/agenda/visualizacao',
          origem: NotificationOrigin.SYSTEM_AUTOMATION,
          tipoPublico,
          ministerioId: isSingleMinistry ? uniqueMinistryIds[0] : null,
          scheduledAt: now,
          idempotencyKey: `tenant:${tenantId}:evento:${evento.id}:cancelled:${cooldownBucket}`,
          criadoPorId: actorUserId,
          userIds: generalUserIds,
        });
      }
    } catch (error) {
      this.logger.error(
        `Falha ao notificar cancelamento do evento ${evento.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async cancelEventReminder(tenantId: string, eventoId: string) {
    if (!this.notificationDispatch || !this.prisma.notification) return;

    const idempotencyKey = this.getEventReminderIdempotencyKey(tenantId, eventoId);
    const existing = await this.prisma.notification.findUnique({
      where: { idempotencyKey },
    });

    if (existing) {
      await this.notificationDispatch.cancelNotification(existing.id, tenantId);
    }
  }

  private async notifyRegisteredMembersOnChange(
    tenantId: string,
    evento: {
      id: string;
      titulo: string;
      dataInicio: Date;
      local?: string | null;
    },
    dateChanged: boolean,
    locationChanged: boolean,
    actorUserId: string,
  ) {
    if (
      !this.notificationDispatch ||
      typeof this.prisma.eventoInscricao?.findMany !== 'function'
    ) {
      return;
    }

    try {
      const registrations = await this.prisma.eventoInscricao.findMany({
        where: {
          tenantId,
          eventoId: evento.id,
          status: StatusInscricaoEvento.CONFIRMADA,
        },
        select: {
          userId: true,
          membro: {
            select: {
              user: { select: { id: true } },
            },
          },
        },
      });

      const userIds = Array.from(
        new Set(
          registrations
            .map((r) => r.userId ?? r.membro?.user?.id)
            .filter((uid): uid is string => Boolean(uid) && uid !== actorUserId),
        ),
      );

      if (userIds.length === 0) return;

      const dataInicioDate = new Date(evento.dataInicio);
      const dataFormatada = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'America/Sao_Paulo',
      }).format(dataInicioDate);
      const horarioFormatado = new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(dataInicioDate);

      const changeSummary =
        dateChanged && locationChanged
          ? `Nova data/horário (${dataFormatada} às ${horarioFormatado}) e novo local${evento.local ? `: ${evento.local}` : ''}.`
          : dateChanged
            ? `Nova data/horário: ${dataFormatada} às ${horarioFormatado}.`
            : `Novo local: ${evento.local || 'a definir'}.`;

      const cooldownBucket = Math.floor(Date.now() / (5 * 60 * 1000));
      await this.notificationDispatch.createNotification({
        tenantId,
        titulo: `Atualização no evento: ${evento.titulo}`,
        mensagem: `O evento "${evento.titulo}" em que você confirmou presença foi atualizado. ${changeSummary}`,
        urlDestino: '/agenda/visualizacao',
        origem: NotificationOrigin.SYSTEM_AUTOMATION,
        tipoPublico: NotificationAudienceType.SPECIFIC_USERS,
        ministerioId: null,
        scheduledAt: new Date(),
        idempotencyKey: `tenant:${tenantId}:evento:${evento.id}:updated:${cooldownBucket}`,
        criadoPorId: actorUserId,
        userIds,
      });
    } catch (error) {
      this.logger.error(
        `Falha ao notificar inscritos sobre alteração do evento ${evento.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
