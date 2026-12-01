import { BadRequestException, Injectable } from '@nestjs/common';
import { AcaoAuditoria } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { UpdatePlatformConfigDto } from './dto/update-platform-config.dto';

export const PLATFORM_CONFIG_SINGLETON_ID = 'default';
export const DEFAULT_WHATSAPP_GREETING_TEMPLATE =
  'Olá! Tenho interesse no plano {plano} da One Elo para a igreja {igreja}.';

export interface PublicPlatformContact {
  commercialWhatsapp: string | null;
  commercialEmail: string | null;
  whatsappGreetingTemplate: string;
}

export interface AdminPlatformConfig extends PublicPlatformContact {
  updatedAt: Date | null;
  updatedByUserId: string | null;
}

@Injectable()
export class PlatformConfigService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeWhatsapp(raw?: string | null): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }

    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      throw new BadRequestException(
        'WhatsApp comercial inválido. Informe o número com DDI e DDD (10 a 15 dígitos, ex: +5511999999999).',
      );
    }

    return `+${digits}`;
  }

  private normalizeWhatsappSilent(raw?: string | null): string | null {
    if (!raw) return null;
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      return null;
    }
    return `+${digits}`;
  }

  private normalizeEmail(raw?: string | null): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    const trimmed = raw.trim().toLowerCase();
    return trimmed || null;
  }

  private normalizeTemplate(raw?: string | null): string | null {
    if (raw === undefined || raw === null) {
      return null;
    }
    const trimmed = raw.trim();
    return trimmed || null;
  }

  async getPublicContact(): Promise<PublicPlatformContact> {
    const record = await this.prisma.platformConfig.findUnique({
      where: { id: PLATFORM_CONFIG_SINGLETON_ID },
    });

    if (record) {
      return {
        commercialWhatsapp: this.normalizeWhatsappSilent(record.commercialWhatsapp),
        commercialEmail: this.normalizeEmail(record.commercialEmail),
        whatsappGreetingTemplate:
          record.whatsappGreetingTemplate?.trim() || DEFAULT_WHATSAPP_GREETING_TEMPLATE,
      };
    }

    return {
      commercialWhatsapp: this.normalizeWhatsappSilent(process.env.COMMERCIAL_WHATSAPP),
      commercialEmail: this.normalizeEmail(process.env.COMMERCIAL_EMAIL),
      whatsappGreetingTemplate: DEFAULT_WHATSAPP_GREETING_TEMPLATE,
    };
  }

  async getAdminConfig(): Promise<AdminPlatformConfig> {
    const record = await this.prisma.platformConfig.findUnique({
      where: { id: PLATFORM_CONFIG_SINGLETON_ID },
    });

    if (record) {
      return {
        commercialWhatsapp: this.normalizeWhatsappSilent(record.commercialWhatsapp),
        commercialEmail: this.normalizeEmail(record.commercialEmail),
        whatsappGreetingTemplate:
          record.whatsappGreetingTemplate?.trim() || DEFAULT_WHATSAPP_GREETING_TEMPLATE,
        updatedAt: record.updatedAt,
        updatedByUserId: record.updatedByUserId,
      };
    }

    return {
      commercialWhatsapp: this.normalizeWhatsappSilent(process.env.COMMERCIAL_WHATSAPP),
      commercialEmail: this.normalizeEmail(process.env.COMMERCIAL_EMAIL),
      whatsappGreetingTemplate: DEFAULT_WHATSAPP_GREETING_TEMPLATE,
      updatedAt: null,
      updatedByUserId: null,
    };
  }

  async updateConfig(
    dto: UpdatePlatformConfigDto,
    adminId: string,
    ipAddress?: string,
  ): Promise<AdminPlatformConfig> {
    const previous = await this.prisma.platformConfig.findUnique({
      where: { id: PLATFORM_CONFIG_SINGLETON_ID },
    });

    const commercialWhatsapp =
      dto.commercialWhatsapp !== undefined
        ? this.normalizeWhatsapp(dto.commercialWhatsapp)
        : (previous?.commercialWhatsapp ?? null);

    const commercialEmail =
      dto.commercialEmail !== undefined
        ? this.normalizeEmail(dto.commercialEmail)
        : (previous?.commercialEmail ?? null);

    const whatsappGreetingTemplate =
      dto.whatsappGreetingTemplate !== undefined
        ? this.normalizeTemplate(dto.whatsappGreetingTemplate)
        : (previous?.whatsappGreetingTemplate ?? null);

    const updated = await this.prisma.platformConfig.upsert({
      where: { id: PLATFORM_CONFIG_SINGLETON_ID },
      create: {
        id: PLATFORM_CONFIG_SINGLETON_ID,
        commercialWhatsapp,
        commercialEmail,
        whatsappGreetingTemplate,
        updatedByUserId: adminId,
      },
      update: {
        commercialWhatsapp,
        commercialEmail,
        whatsappGreetingTemplate,
        updatedByUserId: adminId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: null,
        userId: adminId,
        entidade: 'PlatformConfig',
        entidadeId: PLATFORM_CONFIG_SINGLETON_ID,
        acao: AcaoAuditoria.ATUALIZAR,
        payloadBefore: previous
          ? {
              commercialWhatsapp: previous.commercialWhatsapp,
              commercialEmail: previous.commercialEmail,
              whatsappGreetingTemplate: previous.whatsappGreetingTemplate,
            }
          : undefined,
        payloadAfter: {
          commercialWhatsapp: updated.commercialWhatsapp,
          commercialEmail: updated.commercialEmail,
          whatsappGreetingTemplate: updated.whatsappGreetingTemplate,
        },
        ipAddress,
      },
    });

    return {
      commercialWhatsapp: this.normalizeWhatsappSilent(updated.commercialWhatsapp),
      commercialEmail: this.normalizeEmail(updated.commercialEmail),
      whatsappGreetingTemplate:
        updated.whatsappGreetingTemplate?.trim() || DEFAULT_WHATSAPP_GREETING_TEMPLATE,
      updatedAt: updated.updatedAt,
      updatedByUserId: updated.updatedByUserId,
    };
  }
}
