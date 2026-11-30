import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  AcaoAuditoria,
  BillingCycle,
  LeadOrigin,
  LeadStatus,
  Plano,
  Role,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LeadsService } from './leads.service';

describe('LeadsService', () => {
  let service: LeadsService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      lead: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
    };
    service = new LeadsService(prisma as unknown as PrismaService);
  });

  describe('create (Landing Page)', () => {
    it('descarta silenciosamente quando o honeypot website estiver preenchido', async () => {
      const result = await service.create({
        nome: 'Bot Spam',
        email: 'bot@spam.com',
        website: 'https://spam.example',
      });

      expect(result).toEqual({ discarded: true });
      expect(prisma.lead.create).not.toHaveBeenCalled();
    });

    it('cria lead da landing com origem LANDING, status NOVO e tenantId null mesmo com honeypot vazio', async () => {
      prisma.lead.create.mockResolvedValue({
        id: 'lead-1',
        nome: 'Pastor João',
        email: 'joao@igreja.org',
        planoInteresse: Plano.PROFISSIONAL,
        ciclo: BillingCycle.ANUAL,
        origem: LeadOrigin.LANDING,
        status: LeadStatus.NOVO,
      });

      const result = await service.create({
        nome: '  Pastor João  ',
        email: '  JOAO@IGREJA.ORG ',
        telefone: '+5511999998888',
        nomeIgreja: 'Igreja Esperança',
        planoInteresse: Plano.PROFISSIONAL,
        ciclo: BillingCycle.ANUAL,
        mensagem: 'Quero conhecer o plano Profissional.',
        website: '',
      });

      expect(result).toHaveProperty('id', 'lead-1');
      expect(prisma.lead.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nome: 'Pastor João',
            email: 'joao@igreja.org',
            nomeIgreja: 'Igreja Esperança',
            planoInteresse: Plano.PROFISSIONAL,
            ciclo: BillingCycle.ANUAL,
            origem: LeadOrigin.LANDING,
            tenantId: null,
            status: LeadStatus.NOVO,
          }),
        }),
      );
    });
  });

  describe('createUpgradeLead (Dashboard autenticado)', () => {
    it('deriva tenantId, nomeIgreja, nome e email no servidor a partir do usuario autenticado', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        nome: 'Maria Admin',
        email: 'maria@igreja.org',
        telefoneLogin: '+5511988887777',
        tenantId: 'tenant-1',
        tenant: {
          id: 'tenant-1',
          nome: 'Comunidade Graça',
          slug: 'comunidade-graca',
          plano: Plano.GRATUITO,
        },
        membro: { whatsapp: '+5511977776666' },
      });
      prisma.lead.create.mockResolvedValue({
        id: 'lead-upg-1',
        origem: LeadOrigin.UPGRADE_DASHBOARD,
        tenantId: 'tenant-1',
      });

      const result = await service.createUpgradeLead(
        {
          sub: 'user-1',
          email: 'maria@igreja.org',
          role: Role.ADMIN,
          tenantId: 'tenant-1',
        },
        {
          planoInteresse: Plano.BASICO,
          ciclo: BillingCycle.MENSAL,
          mensagem: 'Precisamos do módulo financeiro.',
        },
      );

      expect(result).toHaveProperty('id', 'lead-upg-1');
      expect(prisma.lead.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            nome: 'Maria Admin',
            email: 'maria@igreja.org',
            telefone: '+5511988887777',
            nomeIgreja: 'Comunidade Graça',
            tenantId: 'tenant-1',
            origem: LeadOrigin.UPGRADE_DASHBOARD,
            planoInteresse: Plano.BASICO,
            ciclo: BillingCycle.MENSAL,
            status: LeadStatus.NOVO,
          }),
        }),
      );
    });

    it('rejeita solicitacao de upgrade para o plano GRATUITO', async () => {
      await expect(
        service.createUpgradeLead(
          {
            sub: 'user-1',
            email: 'maria@igreja.org',
            role: Role.ADMIN,
            tenantId: 'tenant-1',
          },
          { planoInteresse: Plano.GRATUITO },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.lead.create).not.toHaveBeenCalled();
    });
  });

  describe('Gestao Super Admin', () => {
    it('lista leads com filtros e resumo por status', async () => {
      prisma.lead.findMany.mockResolvedValue([{ id: 'lead-1', status: LeadStatus.NOVO }]);
      prisma.lead.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1);

      const res = await service.listForAdmin({
        status: LeadStatus.NOVO,
        origem: LeadOrigin.UPGRADE_DASHBOARD,
        planoInteresse: Plano.PROFISSIONAL,
      });

      expect(prisma.lead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: LeadStatus.NOVO,
            origem: LeadOrigin.UPGRADE_DASHBOARD,
            planoInteresse: Plano.PROFISSIONAL,
          },
        }),
      );
      expect(res.summary).toEqual({
        total: 6,
        novo: 3,
        contatado: 2,
        convertido: 1,
      });
    });

    it('atualiza status do lead e registra AuditLog', async () => {
      prisma.lead.findUnique.mockResolvedValue({
        id: 'lead-1',
        tenantId: 'tenant-1',
        status: LeadStatus.NOVO,
      });
      prisma.lead.update.mockResolvedValue({
        id: 'lead-1',
        status: LeadStatus.CONVERTIDO,
      });

      const updated = await service.updateStatusForAdmin(
        'lead-1',
        LeadStatus.CONVERTIDO,
        'super-admin-1',
        '127.0.0.1',
      );

      expect(updated.status).toBe(LeadStatus.CONVERTIDO);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            entidade: 'Lead',
            entidadeId: 'lead-1',
            acao: AcaoAuditoria.ATUALIZAR,
            userId: 'super-admin-1',
            payloadBefore: { status: LeadStatus.NOVO },
            payloadAfter: { status: LeadStatus.CONVERTIDO },
          }),
        }),
      );
    });

    it('lanca NotFoundException quando lead nao existir', async () => {
      prisma.lead.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatusForAdmin('inexistente', LeadStatus.CONTATADO, 'super-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
