import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AcaoAuditoria,
  LeadOrigin,
  LeadStatus,
  Plano,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { JwtPayload } from '../../common/types/jwt-payload.interface';
import { CreateLeadDto } from './dto/create-lead.dto';
import { CreateUpgradeLeadDto } from './dto/create-upgrade-lead.dto';
import { ListAdminLeadsQueryDto } from './dto/list-admin-leads-query.dto';

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateLeadDto) {
    // Honeypot preenchido: descarta silenciosamente como sucesso para não sinalizar bot
    if (dto.website && dto.website.trim().length > 0) {
      return { discarded: true };
    }

    return this.prisma.lead.create({
      data: {
        nome: dto.nome.trim(),
        email: dto.email.trim().toLowerCase(),
        telefone: dto.telefone?.trim() || null,
        mensagem: dto.mensagem?.trim() || null,
        planoInteresse: dto.planoInteresse ?? null,
        ciclo: dto.ciclo ?? null,
        nomeIgreja: dto.nomeIgreja?.trim() || null,
        origem: LeadOrigin.LANDING,
        tenantId: null,
        status: LeadStatus.NOVO,
      },
      select: {
        id: true,
        nome: true,
        email: true,
        planoInteresse: true,
        ciclo: true,
        origem: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async createUpgradeLead(user: JwtPayload, dto: CreateUpgradeLeadDto) {
    if (!user.tenantId) {
      throw new BadRequestException(
        'Solicitação de upgrade disponível apenas para usuários vinculados a uma igreja.',
      );
    }

    if (dto.planoInteresse === Plano.GRATUITO) {
      throw new BadRequestException(
        'Selecione um plano pago (Essencial ou Profissional) para solicitar upgrade.',
      );
    }

    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: {
        id: true,
        nome: true,
        email: true,
        telefoneLogin: true,
        tenantId: true,
        tenant: {
          select: {
            id: true,
            nome: true,
            slug: true,
            plano: true,
          },
        },
        membro: {
          select: {
            whatsapp: true,
          },
        },
      },
    });

    if (!dbUser || !dbUser.tenant || dbUser.tenantId !== user.tenantId) {
      throw new NotFoundException('Usuário ou igreja não encontrados.');
    }

    const telefone =
      dto.telefone?.trim() ||
      dbUser.telefoneLogin ||
      dbUser.membro?.whatsapp ||
      null;

    return this.prisma.lead.create({
      data: {
        nome: dbUser.nome,
        email: dbUser.email,
        telefone,
        mensagem: dto.mensagem?.trim() || null,
        planoInteresse: dto.planoInteresse,
        ciclo: dto.ciclo ?? null,
        origem: LeadOrigin.UPGRADE_DASHBOARD,
        tenantId: dbUser.tenant.id,
        nomeIgreja: dbUser.tenant.nome,
        status: LeadStatus.NOVO,
      },
      select: {
        id: true,
        nome: true,
        email: true,
        telefone: true,
        planoInteresse: true,
        ciclo: true,
        origem: true,
        tenantId: true,
        nomeIgreja: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async listForAdmin(filters: ListAdminLeadsQueryDto = {}) {
    const where: {
      status?: LeadStatus;
      origem?: LeadOrigin;
      planoInteresse?: Plano;
    } = {};

    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.origem) {
      where.origem = filters.origem;
    }
    if (filters.planoInteresse) {
      where.planoInteresse = filters.planoInteresse;
    }

    const [items, totalNovo, totalContatado, totalConvertido] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.lead.count({ where: { status: LeadStatus.NOVO } }),
      this.prisma.lead.count({ where: { status: LeadStatus.CONTATADO } }),
      this.prisma.lead.count({ where: { status: LeadStatus.CONVERTIDO } }),
    ]);

    return {
      items,
      total: items.length,
      summary: {
        total: totalNovo + totalContatado + totalConvertido,
        novo: totalNovo,
        contatado: totalContatado,
        convertido: totalConvertido,
      },
    };
  }

  async updateStatusForAdmin(
    id: string,
    status: LeadStatus,
    adminId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.lead.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Lead não encontrado.');
    }

    const updated = await this.prisma.lead.update({
      where: { id },
      data: { status },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: existing.tenantId,
        userId: adminId,
        entidade: 'Lead',
        entidadeId: id,
        acao: AcaoAuditoria.ATUALIZAR,
        payloadBefore: { status: existing.status },
        payloadAfter: { status: updated.status },
        ipAddress,
      },
    });

    return updated;
  }
}
