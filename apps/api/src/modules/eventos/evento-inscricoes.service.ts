import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AcaoAuditoria,
  EventoTipo,
  MinistryRole,
  OrigemInscricaoEvento,
  Plano,
  Prisma,
  Role,
  StatusEvento,
  StatusInscricaoEvento,
  StatusMembro,
} from '@prisma/client';
import { AuthorizationService } from '../../common/authorization/authorization.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlanEnforcementService } from '../../common/plan/plan-enforcement.service';
import { JwtPayload } from '../../common/types/jwt-payload.interface';
import { normalizeSearchText } from '../../common/utils/search-text';
import {
  getPlanCapabilities,
  throwPlanFeatureRestricted,
} from '../../common/utils/tenant-plan';
import {
  extractPhoneDigits,
  normalizeName,
  normalizePhone,
} from '../membros/member-deduplication.helper';
import { CheckinInscricaoDto } from './dto/checkin-inscricao.dto';
import { FilterInscricoesDto } from './dto/filter-inscricoes.dto';
import { AssistirInscricaoDto } from './dto/assistir-inscricao.dto';
import { FilterMembrosEventoDto } from './dto/filter-membros-evento.dto';
import {
  canSelfCancelRegistration,
  extractCheckinIdentifier,
  generateConfirmationCode,
  generateTicketToken,
  isRegistrationWindowOpen,
  maskEmail,
  maskPhone,
} from './evento-inscricao.helper';

@Injectable()
export class EventoInscricoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    @Optional()
    private readonly planEnforcement?: PlanEnforcementService,
  ) {}

  private async assertInternalRegistrationEnabled(tenantId: string) {
    if (this.planEnforcement) {
      await this.planEnforcement.assertFeatureEnabled(
        tenantId,
        'eventRegistrationInternal',
      );
      return;
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { plano: true, limiteMembros: true },
    });
    if (
      tenant &&
      !getPlanCapabilities(tenant.plano ?? Plano.GRATUITO, tenant.limiteMembros)
        .eventRegistrationInternal
    ) {
      throwPlanFeatureRestricted('eventRegistrationInternal');
    }
  }

  async resolveRegistrationAccess(
    tenantId: string,
    eventoId: string,
    user: JwtPayload,
  ): Promise<{ allowed: boolean; isFullAccess: boolean }> {
    if (this.authorization.canManageTenant(user)) {
      return { allowed: true, isFullAccess: true };
    }

    if (user.role !== Role.BASIC || !user.memberId) {
      return { allowed: false, isFullAccess: false };
    }

    const linkedLeader = await this.prisma.eventoMinisterio.findFirst({
      where: {
        eventoId,
        evento: { tenantId },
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
      select: { eventoId: true },
    });

    return {
      allowed: Boolean(linkedLeader),
      isFullAccess: false,
    };
  }

  async resolveAssistedRegistrationAccess(
    tenantId: string,
    eventoId: string,
    user: JwtPayload,
  ): Promise<{ allowed: boolean; isFullAccess: boolean }> {
    if (this.authorization.canManageTenant(user)) {
      return { allowed: true, isFullAccess: true };
    }

    if (user.role !== Role.BASIC || !user.memberId) {
      return { allowed: false, isFullAccess: false };
    }

    const linkedLeader = await this.prisma.eventoMinisterio.findFirst({
      where: {
        eventoId,
        evento: {
          tenantId,
          tipo: { in: [EventoTipo.MINISTERIO, EventoTipo.REUNIAO_INTERNA] },
        },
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
      select: { eventoId: true },
    });

    return {
      allowed: Boolean(linkedLeader),
      isFullAccess: false,
    };
  }

  private async generateUniqueConfirmationCode(
    tx: Prisma.TransactionClient,
    eventoId: string,
  ): Promise<string> {
    let codigoConfirmacao = generateConfirmationCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const collision = await tx.eventoInscricao.findUnique({
        where: {
          eventoId_codigoConfirmacao: {
            eventoId,
            codigoConfirmacao,
          },
        },
        select: { id: true },
      });
      if (!collision) break;
      codigoConfirmacao = generateConfirmationCode();
    }
    return codigoConfirmacao;
  }

  private async assertCanUserRegisterForEvent(
    tenantId: string,
    evento: {
      id: string;
      tipo: EventoTipo;
      ministerios: Array<{ ministerioId: string }>;
    },
    user: JwtPayload,
  ) {
    if (this.authorization.canManageTenant(user)) {
      return;
    }

    const ministerioIds = evento.ministerios.map((m) => m.ministerioId);

    if (evento.tipo === EventoTipo.REUNIAO_INTERNA) {
      if (!user.memberId || ministerioIds.length === 0) {
        throw new ForbiddenException(
          'Acesso negado para confirmar presença nesta reunião interna.',
        );
      }
      const isLeader = await this.prisma.ministerioMembro.findFirst({
        where: {
          membroId: user.memberId,
          ministerioId: { in: ministerioIds },
          role: { in: [MinistryRole.LEADER, MinistryRole.ASSISTANT_LEADER] },
          ministerio: { tenantId, ativo: true },
        },
        select: { ministerioId: true },
      });
      if (!isLeader) {
        throw new ForbiddenException(
          'Acesso negado para confirmar presença nesta reunião interna.',
        );
      }
      return;
    }

    if (evento.tipo === EventoTipo.MINISTERIO) {
      if (!user.memberId || ministerioIds.length === 0) {
        throw new ForbiddenException(
          'Apenas membros vinculados aos ministérios do evento podem confirmar presença.',
        );
      }
      const isMember = await this.prisma.ministerioMembro.findFirst({
        where: {
          membroId: user.memberId,
          ministerioId: { in: ministerioIds },
          ministerio: { tenantId, ativo: true },
        },
        select: { ministerioId: true },
      });
      if (!isMember) {
        throw new ForbiddenException(
          'Apenas membros vinculados aos ministérios do evento podem confirmar presença.',
        );
      }
    }
  }

  private sanitizeInscricaoForView<
    T extends {
      whatsapp?: string | null;
      email?: string | null;
      observacao?: string | null;
      desejaContatoPastoral: boolean;
    },
  >(item: T, isFullAccess: boolean) {
    if (isFullAccess) {
      return {
        ...item,
        contactsMasked: false,
      };
    }

    return {
      ...item,
      whatsapp: maskPhone(item.whatsapp),
      email: maskEmail(item.email),
      observacao: null,
      desejaContatoPastoral: false,
      ticketToken: undefined,
      contactsMasked: true,
    };
  }

  async confirmarPresencaInterna(
    tenantId: string,
    eventoId: string,
    user: JwtPayload,
  ) {
    await this.assertInternalRegistrationEnabled(tenantId);

    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      include: {
        ministerios: {
          select: { ministerioId: true },
        },
      },
    });

    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    await this.assertCanUserRegisterForEvent(tenantId, evento, user);

    if (!evento.aceitaInscricao) {
      throw new BadRequestException(
        'Este evento não está configurado para receber confirmações de presença.',
      );
    }

    if (evento.status === StatusEvento.CANCELADO) {
      throw new BadRequestException(
        'Não é possível confirmar presença em um evento cancelado.',
      );
    }

    if (!isRegistrationWindowOpen(evento)) {
      throw new BadRequestException(
        'As inscrições para este evento já foram encerradas.',
      );
    }

    let nome = user.email;
    let email: string | null = user.email ?? null;
    let whatsapp: string | null = null;
    const membroId = user.memberId ?? null;

    if (membroId) {
      const membro = await this.prisma.client.membro.findFirst({
        where: { id: membroId, tenantId },
        select: { id: true, nome: true, email: true, whatsapp: true },
      });
      if (membro) {
        nome = membro.nome;
        email = membro.email ?? email;
        whatsapp = membro.whatsapp ?? null;
      }
    } else {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.sub },
        select: { nome: true, email: true, telefoneLogin: true },
      });
      if (dbUser) {
        nome = dbUser.nome;
        email = dbUser.email;
        whatsapp = dbUser.telefoneLogin ?? null;
      }
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tb_event WHERE id = ${eventoId} AND tenant_id = ${tenantId} FOR UPDATE`;

      const existing = await tx.eventoInscricao.findFirst({
        where: {
          tenantId,
          eventoId,
          status: {
            in: [
              StatusInscricaoEvento.CONFIRMADA,
              StatusInscricaoEvento.PRESENTE,
            ],
          },
          ...(membroId ? { membroId } : { userId: user.sub }),
        },
      });

      if (existing) {
        return {
          alreadyRegistered: true,
          inscricao: existing,
        };
      }

      if (evento.limiteVagas !== null && evento.limiteVagas !== undefined) {
        const activeCount = await tx.eventoInscricao.count({
          where: {
            tenantId,
            eventoId,
            status: {
              in: [
                StatusInscricaoEvento.CONFIRMADA,
                StatusInscricaoEvento.PRESENTE,
              ],
            },
          },
        });

        if (activeCount >= evento.limiteVagas) {
          throw new ConflictException({
            code: 'EVENT_CAPACITY_REACHED',
            message: 'Vagas esgotadas para este evento.',
          });
        }
      }

      const codigoConfirmacao = await this.generateUniqueConfirmationCode(
        tx,
        eventoId,
      );

      const created = await tx.eventoInscricao.create({
        data: {
          tenantId,
          eventoId,
          membroId,
          userId: user.sub,
          codigoConfirmacao,
          ticketToken: generateTicketToken(),
          origem: OrigemInscricaoEvento.MEMBRO,
          nome: nome.trim(),
          nomeNormalizado: normalizeName(nome),
          whatsapp,
          email,
          status: StatusInscricaoEvento.CONFIRMADA,
        },
      });

      return {
        alreadyRegistered: false,
        inscricao: created,
      };
    });
  }

  async cancelarInscricaoInterna(
    tenantId: string,
    eventoId: string,
    user: JwtPayload,
  ) {
    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      select: { id: true, status: true, dataInicio: true },
    });

    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    const inscricao = await this.prisma.eventoInscricao.findFirst({
      where: {
        tenantId,
        eventoId,
        status: {
          in: [
            StatusInscricaoEvento.CONFIRMADA,
            StatusInscricaoEvento.PRESENTE,
          ],
        },
        ...(user.memberId ? { membroId: user.memberId } : { userId: user.sub }),
      },
    });

    if (!inscricao) {
      throw new NotFoundException('Confirmação de presença não encontrada.');
    }

    if (inscricao.status === StatusInscricaoEvento.PRESENTE) {
      throw new BadRequestException(
        'Não é possível cancelar após o check-in já ter sido realizado.',
      );
    }

    if (!canSelfCancelRegistration(evento)) {
      throw new BadRequestException(
        'O cancelamento só é permitido antes do início do evento.',
      );
    }

    const updated = await this.prisma.eventoInscricao.update({
      where: { id: inscricao.id },
      data: {
        status: StatusInscricaoEvento.CANCELADA,
        cancelledAt: new Date(),
      },
    });

    return {
      message: 'Confirmação de presença cancelada com sucesso.',
      inscricao: updated,
    };
  }

  async listarMinhasInscricoes(tenantId: string, user: JwtPayload) {
    const nowMinusOneDay = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.prisma.eventoInscricao.findMany({
      where: {
        tenantId,
        status: {
          in: [
            StatusInscricaoEvento.CONFIRMADA,
            StatusInscricaoEvento.PRESENTE,
          ],
        },
        ...(user.memberId ? { membroId: user.memberId } : { userId: user.sub }),
        evento: {
          status: { not: StatusEvento.CANCELADO },
          dataInicio: { gte: nowMinusOneDay },
        },
      },
      orderBy: {
        evento: { dataInicio: 'asc' },
      },
      select: {
        id: true,
        codigoConfirmacao: true,
        ticketToken: true,
        status: true,
        checkedInAt: true,
        createdAt: true,
        evento: {
          select: {
            id: true,
            titulo: true,
            descricao: true,
            local: true,
            tipo: true,
            dataInicio: true,
            dataFim: true,
            status: true,
            exigirCheckin: true,
            bannerUrl: true,
          },
        },
      },
    });
  }

  async listarInscritosEvento(
    tenantId: string,
    eventoId: string,
    query: FilterInscricoesDto,
    user: JwtPayload,
  ) {
    const access = await this.resolveRegistrationAccess(
      tenantId,
      eventoId,
      user,
    );
    if (!access.allowed) {
      throw new ForbiddenException(
        'Acesso negado para visualizar inscritos deste evento.',
      );
    }

    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      select: {
        id: true,
        titulo: true,
        tipo: true,
        status: true,
        dataInicio: true,
        dataFim: true,
        local: true,
        aceitaInscricao: true,
        permitirInscricaoPublica: true,
        limiteVagas: true,
        inscricoesEncerramEm: true,
        exigirCheckin: true,
      },
    });

    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    const allRows = await this.prisma.eventoInscricao.findMany({
      where: { tenantId, eventoId },
      orderBy: [{ status: 'asc' }, { nome: 'asc' }],
    });

    let totalConfirmadas = 0;
    let totalPresentes = 0;
    let totalCanceladas = 0;
    let interessadosContato = 0;

    for (const row of allRows) {
      if (row.status === StatusInscricaoEvento.CONFIRMADA) {
        totalConfirmadas += 1;
      } else if (row.status === StatusInscricaoEvento.PRESENTE) {
        totalPresentes += 1;
      } else if (row.status === StatusInscricaoEvento.CANCELADA) {
        totalCanceladas += 1;
      }

      if (
        row.desejaContatoPastoral &&
        row.status !== StatusInscricaoEvento.CANCELADA
      ) {
        interessadosContato += 1;
      }
    }

    const totalAtivas = totalConfirmadas + totalPresentes;
    const vagasRestantes =
      evento.limiteVagas !== null && evento.limiteVagas !== undefined
        ? Math.max(0, evento.limiteVagas - totalAtivas)
        : null;

    const searchNorm = query.search?.trim()
      ? normalizeSearchText(query.search)
      : '';
    const searchCode = query.search?.trim().toUpperCase() ?? '';

    const filtered = allRows.filter((row) => {
      if (query.origem && row.origem !== query.origem) {
        return false;
      }
      if (query.status && row.status !== query.status) {
        return false;
      }
      if (searchNorm) {
        const matchesName = normalizeSearchText(row.nome).includes(searchNorm);
        const matchesCode = row.codigoConfirmacao
          .toUpperCase()
          .includes(searchCode);
        const matchesPhone =
          access.isFullAccess &&
          Boolean(row.whatsapp && row.whatsapp.includes(query.search!.trim()));
        if (!matchesName && !matchesCode && !matchesPhone) {
          return false;
        }
      }
      return true;
    });

    const assistAccess = access.isFullAccess
      ? access
      : await this.resolveAssistedRegistrationAccess(tenantId, eventoId, user);

    return {
      evento,
      canManagePastoralConversion: access.isFullAccess,
      canAssistRegister: assistAccess.allowed,
      canExport: access.isFullAccess,
      contactsMasked: !access.isFullAccess,
      resumo: {
        totalConfirmadas,
        totalPresentes,
        totalCanceladas,
        totalAtivas,
        vagasRestantes,
        ...(access.isFullAccess ? { interessadosContato } : {}),
      },
      inscricoes: filtered.map((row) =>
        this.sanitizeInscricaoForView(row, access.isFullAccess),
      ),
    };
  }

  async listarMembrosDisponiveis(
    tenantId: string,
    eventoId: string,
    query: FilterMembrosEventoDto,
    user: JwtPayload,
  ) {
    await this.assertInternalRegistrationEnabled(tenantId);

    const access = await this.resolveAssistedRegistrationAccess(
      tenantId,
      eventoId,
      user,
    );
    if (!access.allowed) {
      throw new ForbiddenException(
        'Acesso negado para buscar membros neste evento.',
      );
    }

    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      select: { id: true },
    });
    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    const activeRegistrations = await this.prisma.eventoInscricao.findMany({
      where: {
        tenantId,
        eventoId,
        membroId: { not: null },
        status: {
          in: [
            StatusInscricaoEvento.CONFIRMADA,
            StatusInscricaoEvento.PRESENTE,
          ],
        },
      },
      select: { membroId: true },
    });

    const registeredMemberIds = Array.from(
      new Set(
        activeRegistrations
          .map((item) => item.membroId)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const membros = await this.prisma.client.membro.findMany({
      where: {
        tenantId,
        status: StatusMembro.ATIVO,
        ...(registeredMemberIds.length > 0
          ? { id: { notIn: registeredMemberIds } }
          : {}),
      },
      select: {
        id: true,
        nome: true,
        nomeExibicao: true,
        ...(access.isFullAccess ? { whatsapp: true, email: true } : {}),
        user: { select: { id: true } },
      },
      orderBy: { nome: 'asc' },
    });

    const searchNorm = query.search?.trim()
      ? normalizeSearchText(query.search)
      : '';

    const filtered = searchNorm
      ? membros.filter(
          (m) =>
            normalizeSearchText(m.nome).includes(searchNorm) ||
            normalizeSearchText(m.nomeExibicao).includes(searchNorm),
        )
      : membros;

    return filtered.map((m) => ({
      id: m.id,
      nome: m.nome,
      nomeExibicao: m.nomeExibicao ?? null,
      temUsuario: Boolean(m.user?.id),
      ...(access.isFullAccess
        ? {
            whatsapp: m.whatsapp ?? null,
            email: m.email ?? null,
          }
        : {}),
    }));
  }

  async inscreverMembroAssistido(
    tenantId: string,
    eventoId: string,
    dto: AssistirInscricaoDto,
    user: JwtPayload,
  ) {
    await this.assertInternalRegistrationEnabled(tenantId);

    const access = await this.resolveAssistedRegistrationAccess(
      tenantId,
      eventoId,
      user,
    );
    if (!access.allowed) {
      throw new ForbiddenException(
        'Acesso negado para inscrever membros neste evento.',
      );
    }

    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      select: {
        id: true,
        status: true,
        aceitaInscricao: true,
        limiteVagas: true,
      },
    });
    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    if (!evento.aceitaInscricao) {
      throw new BadRequestException(
        'Este evento não está configurado para receber inscrições.',
      );
    }

    if (evento.status !== StatusEvento.AGENDADO) {
      throw new BadRequestException(
        'Só é possível inscrever membros em eventos agendados.',
      );
    }

    const membro = await this.prisma.client.membro.findFirst({
      where: {
        id: dto.membroId,
        tenantId,
        status: StatusMembro.ATIVO,
      },
      select: {
        id: true,
        nome: true,
        email: true,
        whatsapp: true,
        user: { select: { id: true } },
      },
    });

    if (!membro) {
      throw new NotFoundException('Membro ativo não encontrado.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tb_event WHERE id = ${eventoId} AND tenant_id = ${tenantId} FOR UPDATE`;

      const existing = await tx.eventoInscricao.findFirst({
        where: {
          tenantId,
          eventoId,
          status: {
            in: [
              StatusInscricaoEvento.CONFIRMADA,
              StatusInscricaoEvento.PRESENTE,
            ],
          },
          OR: [
            { membroId: membro.id },
            ...(membro.user?.id ? [{ userId: membro.user.id }] : []),
          ],
        },
      });

      if (existing) {
        throw new ConflictException({
          code: 'EVENT_MEMBER_ALREADY_REGISTERED',
          message: 'Este membro já possui inscrição ativa neste evento.',
        });
      }

      if (evento.limiteVagas !== null && evento.limiteVagas !== undefined) {
        const activeCount = await tx.eventoInscricao.count({
          where: {
            tenantId,
            eventoId,
            status: {
              in: [
                StatusInscricaoEvento.CONFIRMADA,
                StatusInscricaoEvento.PRESENTE,
              ],
            },
          },
        });

        if (activeCount >= evento.limiteVagas) {
          throw new ConflictException({
            code: 'EVENT_CAPACITY_REACHED',
            message: 'Vagas esgotadas para este evento.',
          });
        }
      }

      const codigoConfirmacao = await this.generateUniqueConfirmationCode(
        tx,
        eventoId,
      );

      return tx.eventoInscricao.create({
        data: {
          tenantId,
          eventoId,
          membroId: membro.id,
          userId: membro.user?.id ?? null,
          codigoConfirmacao,
          ticketToken: generateTicketToken(),
          origem: OrigemInscricaoEvento.MEMBRO,
          nome: membro.nome.trim(),
          nomeNormalizado: normalizeName(membro.nome),
          whatsapp: membro.whatsapp ?? null,
          email: membro.email ?? null,
          status: StatusInscricaoEvento.CONFIRMADA,
        },
      });
    });

    return {
      message: 'Inscrição realizada com sucesso.',
      inscricao: this.sanitizeInscricaoForView(created, access.isFullAccess),
    };
  }

  async realizarCheckin(
    tenantId: string,
    eventoId: string,
    dto: CheckinInscricaoDto,
    user: JwtPayload,
  ) {
    const access = await this.resolveRegistrationAccess(
      tenantId,
      eventoId,
      user,
    );
    if (!access.allowed) {
      throw new ForbiddenException(
        'Acesso negado para realizar check-in neste evento.',
      );
    }

    const evento = await this.prisma.evento.findFirst({
      where: { id: eventoId, tenantId },
      select: { id: true, status: true },
    });
    if (!evento) {
      throw new NotFoundException('Evento não encontrado.');
    }

    if (evento.status === StatusEvento.CANCELADO) {
      throw new BadRequestException(
        'Não é possível realizar check-in em um evento cancelado.',
      );
    }

    const parsed = extractCheckinIdentifier(dto, eventoId);
    if (parsed.mismatchEventoId) {
      throw new BadRequestException(
        'Este ingresso pertence a outro evento.',
      );
    }

    if (
      !parsed.inscricaoId &&
      !parsed.ticketToken &&
      !parsed.codigoConfirmacao
    ) {
      throw new BadRequestException(
        'Informe o código de confirmação ou leia um QR Code válido.',
      );
    }

    const inscricao = await this.prisma.eventoInscricao.findFirst({
      where: {
        tenantId,
        eventoId,
        ...(parsed.inscricaoId ? { id: parsed.inscricaoId } : {}),
        ...(parsed.ticketToken ? { ticketToken: parsed.ticketToken } : {}),
        ...(parsed.codigoConfirmacao
          ? { codigoConfirmacao: parsed.codigoConfirmacao }
          : {}),
      },
    });

    if (!inscricao) {
      throw new NotFoundException(
        'Ingresso ou inscrição não encontrados para este evento.',
      );
    }

    if (inscricao.status === StatusInscricaoEvento.CANCELADA) {
      throw new BadRequestException(
        'Esta inscrição foi cancelada e não pode realizar check-in.',
      );
    }

    if (inscricao.status === StatusInscricaoEvento.PRESENTE) {
      return {
        alreadyCheckedIn: true,
        checkedInAt: inscricao.checkedInAt,
        inscricao: this.sanitizeInscricaoForView(
          inscricao,
          access.isFullAccess,
        ),
      };
    }

    const now = new Date();
    const updated = await this.prisma.eventoInscricao.update({
      where: { id: inscricao.id },
      data: {
        status: StatusInscricaoEvento.PRESENTE,
        checkedInAt: now,
        checkedInByUserId: user.sub,
      },
    });

    return {
      alreadyCheckedIn: false,
      checkedInAt: updated.checkedInAt,
      inscricao: this.sanitizeInscricaoForView(updated, access.isFullAccess),
    };
  }

  async converterEmVisitante(
    tenantId: string,
    eventoId: string,
    inscricaoId: string,
    user: JwtPayload,
    ip?: string | null,
  ) {
    if (!this.authorization.canManageTenant(user)) {
      throw new ForbiddenException(
        'Apenas administradores ou equipe podem cadastrar inscritos como visitantes.',
      );
    }

    const [evento, inscricao] = await Promise.all([
      this.prisma.evento.findFirst({
        where: { id: eventoId, tenantId },
        select: { id: true, titulo: true },
      }),
      this.prisma.eventoInscricao.findFirst({
        where: { id: inscricaoId, eventoId, tenantId },
      }),
    ]);

    if (!evento || !inscricao) {
      throw new NotFoundException('Inscrição não encontrada para este evento.');
    }

    if (inscricao.visitanteMembroId || inscricao.membroId) {
      return {
        alreadyLinked: true,
        membroId: inscricao.visitanteMembroId ?? inscricao.membroId,
        inscricao,
      };
    }

    const phoneNorm = normalizePhone(inscricao.whatsapp).phone ?? null;
    const phoneDigits = extractPhoneDigits(phoneNorm || inscricao.whatsapp);
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      let existingMemberId: string | null = null;
      let createdNewVisitor = false;

      if (phoneDigits) {
        const candidates = await tx.membro.findMany({
          where: { tenantId, deletedAt: null, whatsapp: { not: null } },
          select: { id: true, whatsapp: true },
        });
        const match = candidates.find(
          (m) => extractPhoneDigits(m.whatsapp) === phoneDigits,
        );
        if (match) {
          existingMemberId = match.id;
        }
      }

      if (!existingMemberId) {
        const created = await tx.membro.create({
          data: {
            tenantId,
            nome: inscricao.nome.trim(),
            whatsapp: phoneNorm ?? inscricao.whatsapp ?? null,
            email: inscricao.email ?? null,
            status: StatusMembro.VISITANTE,
            observacoes: `Visitante cadastrado a partir da inscrição no evento "${evento.titulo}".`,
          },
          select: { id: true },
        });
        existingMemberId = created.id;
        createdNewVisitor = true;
      }

      const updatedInscricao = await tx.eventoInscricao.update({
        where: { id: inscricao.id },
        data: {
          visitanteMembroId: existingMemberId,
          convertidoVisitanteEm: now,
        },
      });

      if (createdNewVisitor) {
        await tx.auditLog.create({
          data: {
            tenantId,
            userId: user.sub,
            entidade: 'Membro',
            entidadeId: existingMemberId,
            acao: AcaoAuditoria.CRIAR,
            ipAddress: ip ?? null,
            payloadAfter: {
              origem: 'EVENTO_INSCRICAO',
              eventoId,
              inscricaoId,
              status: StatusMembro.VISITANTE,
            } as Prisma.InputJsonValue,
          },
        });
      }

      return {
        alreadyLinked: !createdNewVisitor,
        createdNewVisitor,
        membroId: existingMemberId,
        inscricao: updatedInscricao,
      };
    });

    return result;
  }
}
