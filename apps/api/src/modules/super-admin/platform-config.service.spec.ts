import { BadRequestException } from '@nestjs/common';
import { AcaoAuditoria } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  DEFAULT_WHATSAPP_GREETING_TEMPLATE,
  PLATFORM_CONFIG_SINGLETON_ID,
  PlatformConfigService,
} from './platform-config.service';

describe('PlatformConfigService', () => {
  let service: PlatformConfigService;
  let prisma: any;
  const originalEnvWhatsapp = process.env.COMMERCIAL_WHATSAPP;
  const originalEnvEmail = process.env.COMMERCIAL_EMAIL;

  beforeEach(() => {
    delete process.env.COMMERCIAL_WHATSAPP;
    delete process.env.COMMERCIAL_EMAIL;
    prisma = {
      platformConfig: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
    };
    service = new PlatformConfigService(prisma as unknown as PrismaService);
  });

  afterAll(() => {
    if (originalEnvWhatsapp === undefined) delete process.env.COMMERCIAL_WHATSAPP;
    else process.env.COMMERCIAL_WHATSAPP = originalEnvWhatsapp;
    if (originalEnvEmail === undefined) delete process.env.COMMERCIAL_EMAIL;
    else process.env.COMMERCIAL_EMAIL = originalEnvEmail;
  });

  it('usa fallback de variaveis de ambiente quando nao existe registro no banco', async () => {
    process.env.COMMERCIAL_WHATSAPP = '+55 (11) 99999-8888';
    process.env.COMMERCIAL_EMAIL = 'Comercial@OneElo.com.br';
    prisma.platformConfig.findUnique.mockResolvedValue(null);

    const contact = await service.getPublicContact();

    expect(contact).toEqual({
      commercialWhatsapp: '+5511999998888',
      commercialEmail: 'comercial@oneelo.com.br',
      whatsappGreetingTemplate: DEFAULT_WHATSAPP_GREETING_TEMPLATE,
    });
  });

  it('respeita registro salvo no banco inclusive quando WhatsApp for limpo para null (fallback de Lead)', async () => {
    process.env.COMMERCIAL_WHATSAPP = '+5511999998888';
    prisma.platformConfig.findUnique.mockResolvedValue({
      id: PLATFORM_CONFIG_SINGLETON_ID,
      commercialWhatsapp: null,
      commercialEmail: 'contato@oneelo.com.br',
      whatsappGreetingTemplate: null,
    });

    const contact = await service.getPublicContact();

    expect(contact.commercialWhatsapp).toBeNull();
    expect(contact.commercialEmail).toBe('contato@oneelo.com.br');
    expect(contact.whatsappGreetingTemplate).toBe(DEFAULT_WHATSAPP_GREETING_TEMPLATE);
  });

  it('rejeita WhatsApp com menos de 10 digitos ao atualizar configuracao', async () => {
    prisma.platformConfig.findUnique.mockResolvedValue(null);

    await expect(
      service.updateConfig({ commercialWhatsapp: '12345' }, 'super-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.platformConfig.upsert).not.toHaveBeenCalled();
  });

  it('normaliza WhatsApp E.164, email e grava AuditLog ao salvar', async () => {
    prisma.platformConfig.findUnique.mockResolvedValue(null);
    prisma.platformConfig.upsert.mockResolvedValue({
      id: PLATFORM_CONFIG_SINGLETON_ID,
      commercialWhatsapp: '+5511988887777',
      commercialEmail: 'vendas@oneelo.com.br',
      whatsappGreetingTemplate: 'Olá One Elo!',
      updatedAt: new Date('2026-11-30T12:00:00Z'),
      updatedByUserId: 'super-1',
    });

    const res = await service.updateConfig(
      {
        commercialWhatsapp: '55 (11) 98888-7777',
        commercialEmail: 'VENDAS@OneElo.com.br',
        whatsappGreetingTemplate: '  Olá One Elo! ',
      },
      'super-1',
      '10.0.0.1',
    );

    expect(res.commercialWhatsapp).toBe('+5511988887777');
    expect(res.commercialEmail).toBe('vendas@oneelo.com.br');
    expect(res.whatsappGreetingTemplate).toBe('Olá One Elo!');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entidade: 'PlatformConfig',
          entidadeId: PLATFORM_CONFIG_SINGLETON_ID,
          acao: AcaoAuditoria.ATUALIZAR,
          userId: 'super-1',
        }),
      }),
    );
  });
});
