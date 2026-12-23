import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  AcaoAuditoria,
  BillingCycle,
  FinanceRole,
  Plano,
  Prisma,
  Role,
  StatusAssinatura,
  StatusMembro,
  TenantOrigin,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { isReservedSlug } from '../../common/constants/reserved-slugs';
import { getDefaultStoredMemberLimit } from '../../common/utils/tenant-plan';
import { TurnstileService } from '../../common/security/turnstile.service';
import { AuthService } from '../auth/auth.service';
import { normalizeLoginPhone } from '../auth/login-phone';
import { GRACE_PERIOD_DAYS } from '../billing/billing.constants';
import { validateAndDetectDocument } from '../billing/billing-document.util';
import { BillingService } from '../billing/billing.service';
import { PublicSignupDto } from './dto/public-signup.dto';

export const CURRENT_TERMS_VERSION = '2026-11-30';
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type SlugUnavailableReason = 'INVALID_FORMAT' | 'RESERVED' | 'TAKEN';

export interface CheckSlugResult {
  available: boolean;
  normalizedSlug: string;
  reason?: SlugUnavailableReason;
}

export function normalizeChurchSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

@Injectable()
export class PublicSignupService {
  private readonly logger = new Logger(PublicSignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly turnstileService: TurnstileService,
    private readonly billingService: BillingService,
  ) {}

  async checkSlugAvailability(rawSlug: string): Promise<CheckSlugResult> {
    const normalizedSlug = normalizeChurchSlug(rawSlug || '');

    if (
      normalizedSlug.length < 3 ||
      normalizedSlug.length > 48 ||
      !SLUG_REGEX.test(normalizedSlug)
    ) {
      return {
        available: false,
        normalizedSlug,
        reason: 'INVALID_FORMAT',
      };
    }

    if (isReservedSlug(normalizedSlug)) {
      return {
        available: false,
        normalizedSlug,
        reason: 'RESERVED',
      };
    }

    const existing = await this.prisma.tenant.findUnique({
      where: { slug: normalizedSlug },
      select: { id: true },
    });

    if (existing) {
      return {
        available: false,
        normalizedSlug,
        reason: 'TAKEN',
      };
    }

    return {
      available: true,
      normalizedSlug,
    };
  }

  private mapUniqueConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      const target = error.meta?.target;
      const targetStr = Array.isArray(target)
        ? target.join(',').toLowerCase()
        : typeof target === 'string'
          ? target.toLowerCase()
          : '';

      if (targetStr.includes('slug')) {
        throw new ConflictException({
          code: 'SLUG_ALREADY_EXISTS',
          message:
            'Este endereço (slug) já está em uso. Escolha outro identificador para sua igreja.',
        });
      }

      if (targetStr.includes('email')) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message:
            'Já existe uma conta cadastrada com este e-mail. Faça login para acessar sua igreja.',
        });
      }

      if (targetStr.includes('login_phone') || targetStr.includes('telefonelogin')) {
        throw new ConflictException({
          code: 'PHONE_ALREADY_EXISTS',
          message:
            'Já existe uma conta cadastrada com este WhatsApp. Faça login ou utilize outro número.',
        });
      }

      throw new ConflictException({
        code: 'SIGNUP_CONFLICT',
        message:
          'Os dados informados já estão cadastrados na plataforma. Faça login ou ajuste os campos.',
      });
    }

    throw error;
  }

  async registerChurch(dto: PublicSignupDto, ip?: string, userAgent?: string) {
    // Honeypot preenchido: rejeita sem emitir sessão nem vazar detalhes
    if (dto.website && dto.website.trim().length > 0) {
      throw new BadRequestException('Não foi possível processar a solicitação de cadastro.');
    }

    if (!dto.acceptTerms) {
      throw new BadRequestException(
        'É necessário aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.',
      );
    }

    if (dto.senha !== dto.confirmarSenha) {
      throw new BadRequestException('A confirmação de senha não confere com a senha informada.');
    }

    const targetPlano = dto.plano ?? Plano.GRATUITO;
    const isPaidPlan = targetPlano !== Plano.GRATUITO;
    const targetCiclo = dto.ciclo ?? BillingCycle.MENSAL;
    let validatedLegalName = '';

    if (isPaidPlan) {
      if (!this.billingService.isOnlineBillingEnabled()) {
        throw new ForbiddenException(
          'A contratação online está temporariamente desabilitada. Utilize o atendimento comercial.',
        );
      }

      validateAndDetectDocument(dto.document ?? '');

      validatedLegalName = dto.legalName?.trim() || '';
      if (validatedLegalName.length < 2) {
        throw new BadRequestException(
          'Informe a razão social ou nome completo para cobrança.',
        );
      }

      if (!dto.acceptContract) {
        throw new BadRequestException(
          'É obrigatório aceitar o contrato de licenciamento antes de concluir a assinatura.',
        );
      }
    }

    // Verificação anti-bot Cloudflare Turnstile (fail-closed em produção)
    await this.turnstileService.verifyToken(dto.turnstileToken, ip);

    const nomeIgreja = dto.nomeIgreja.trim();
    const nome = dto.nome.trim();
    const email = dto.email.trim().toLowerCase();
    const normalizedSlug = normalizeChurchSlug(dto.slug);

    if (
      normalizedSlug.length < 3 ||
      normalizedSlug.length > 48 ||
      !SLUG_REGEX.test(normalizedSlug)
    ) {
      throw new BadRequestException(
        'O endereço da igreja deve ter entre 3 e 48 caracteres, usando apenas letras minúsculas, números e hífen.',
      );
    }

    if (isReservedSlug(normalizedSlug)) {
      throw new BadRequestException(
        'Este endereço é reservado pela plataforma. Escolha outro identificador para sua igreja.',
      );
    }

    const normalizedWhatsapp = normalizeLoginPhone(dto.whatsapp);
    if (!normalizedWhatsapp) {
      throw new BadRequestException(
        'Informe um número de WhatsApp válido no formato internacional (ex: +5511999999999).',
      );
    }

    const [existingSlug, existingEmail, existingPhone] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { slug: normalizedSlug },
        select: { id: true },
      }),
      this.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true },
      }),
      this.prisma.user.findFirst({
        where: { telefoneLogin: normalizedWhatsapp },
        select: { id: true },
      }),
    ]);

    if (existingSlug) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_EXISTS',
        message:
          'Este endereço (slug) já está em uso. Escolha outro identificador para sua igreja.',
      });
    }

    if (existingEmail) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message:
          'Já existe uma conta cadastrada com este e-mail. Faça login para acessar sua igreja.',
      });
    }

    if (existingPhone) {
      throw new ConflictException({
        code: 'PHONE_ALREADY_EXISTS',
        message:
          'Já existe uma conta cadastrada com este WhatsApp. Faça login ou utilize outro número.',
      });
    }

    const senhaHash = await bcrypt.hash(dto.senha, 10);
    const now = new Date();
    const termsVersion = dto.termsVersion?.trim() || CURRENT_TERMS_VERSION;

    let created: {
      tenant: {
        id: string;
        nome: string;
        slug: string;
        plano: Plano;
        limiteMembros: number;
        logoUrl: string | null;
        logoKey: string | null;
        pwaShortName: string | null;
        pwaIconUrl: string | null;
        pwaIconKey: string | null;
        pwaUpdatedAt: Date | null;
        themePalette: string | null;
        primaryColor: string | null;
      };
      adminUser: {
        id: string;
        nome: string;
        email: string;
        role: Role;
        memberId: string | null;
        onboardingCompletedAt: Date | null;
        tenantId: string | null;
      };
    };

    try {
      created = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            nome: nomeIgreja,
            slug: normalizedSlug,
            email,
            telefone: normalizedWhatsapp,
            plano: targetPlano,
            statusAssinatura: isPaidPlan
              ? StatusAssinatura.TRIAL
              : StatusAssinatura.ATIVA,
            limiteMembros: getDefaultStoredMemberLimit(targetPlano),
            ativo: true,
            origemCadastro: TenantOrigin.SELF_SERVICE,
            termsAcceptedAt: now,
            termsVersion,
          },
          select: {
            id: true,
            nome: true,
            slug: true,
            plano: true,
            limiteMembros: true,
            logoUrl: true,
            logoKey: true,
            pwaShortName: true,
            pwaIconUrl: true,
            pwaIconKey: true,
            pwaUpdatedAt: true,
            themePalette: true,
            primaryColor: true,
          },
        });

        const membro = await tx.membro.create({
          data: {
            tenantId: tenant.id,
            nome,
            email,
            whatsapp: normalizedWhatsapp,
            status: StatusMembro.ATIVO,
          },
          select: { id: true },
        });

        const adminUser = await tx.user.create({
          data: {
            tenantId: tenant.id,
            memberId: membro.id,
            nome,
            email,
            telefoneLogin: normalizedWhatsapp,
            senhaHash,
            role: Role.ADMIN,
            status: UserStatus.ACTIVE,
            ativo: true,
            activatedAt: now,
            onboardingCompletedAt: now,
          },
          select: {
            id: true,
            nome: true,
            email: true,
            role: true,
            memberId: true,
            onboardingCompletedAt: true,
            tenantId: true,
          },
        });

        await tx.financePermission.create({
          data: {
            tenantId: tenant.id,
            userId: adminUser.id,
            role: FinanceRole.FINANCE_MANAGER,
            createdByUserId: adminUser.id,
            updatedByUserId: adminUser.id,
          },
        });

        await tx.auditLog.create({
          data: {
            tenantId: tenant.id,
            userId: adminUser.id,
            entidade: 'Tenant',
            entidadeId: tenant.id,
            acao: AcaoAuditoria.CRIAR,
            payloadAfter: {
              nome: tenant.nome,
              slug: tenant.slug,
              plano: tenant.plano,
              limiteMembros: tenant.limiteMembros,
              origemCadastro: TenantOrigin.SELF_SERVICE,
              termsAcceptedAt: now.toISOString(),
              termsVersion,
            },
            ipAddress: ip,
          },
        });

        return { tenant, adminUser };
      });
    } catch (error) {
      this.mapUniqueConflict(error);
    }

    let checkout: {
      plano: Plano;
      ciclo: BillingCycle;
      subscriptionId: string | null;
      invoiceUrl: string | null;
      graceEndsAt: string;
      error: string | null;
    } | null = null;

    if (isPaidPlan) {
      const graceEndsAt = new Date(now.getTime() + GRACE_PERIOD_DAYS * 86_400_000);
      try {
        await this.billingService.upsertBillingProfile(
          created.tenant.id,
          created.adminUser.id,
          {
            document: dto.document!,
            legalName: validatedLegalName,
            billingEmail: email,
            phone: normalizedWhatsapp,
          },
          ip,
        );

        const result = await this.billingService.startCheckout(
          created.tenant.id,
          created.adminUser.id,
          {
            plano: targetPlano,
            ciclo: targetCiclo,
            acceptContract: true,
            contractVersion: dto.contractVersion,
          },
          ip,
          userAgent,
          { graceEndsAt },
        );

        checkout = {
          plano: targetPlano,
          ciclo: targetCiclo,
          subscriptionId: result.subscriptionId,
          invoiceUrl: result.invoiceUrl,
          graceEndsAt: graceEndsAt.toISOString(),
          error: null,
        };
      } catch (err) {
        this.logger.warn(
          `Falha ao iniciar checkout Asaas no signup do tenant ${created.tenant.id}: ${(err as Error).message}`,
        );
        checkout = {
          plano: targetPlano,
          ciclo: targetCiclo,
          subscriptionId: null,
          invoiceUrl: null,
          graceEndsAt: graceEndsAt.toISOString(),
          error:
            (err as Error).message ||
            'Não foi possível gerar a cobrança no Asaas agora. Acesse Configurações > Assinatura para concluir o pagamento.',
        };
      }
    }

    const session = await this.authService.createSessionForUser(
      {
        ...created.adminUser,
        tenant: {
          ...created.tenant,
          pixConfig: null,
        },
      },
      ip,
    );

    void this.authService
      .sendWelcomeEmail({
        to: created.adminUser.email,
        nome: created.adminUser.nome,
        role: 'ADMIN',
        tenant: created.tenant,
      })
      .catch(() => undefined);

    return {
      message: isPaidPlan
        ? 'Igreja criada com sucesso! Conclua o pagamento para manter seu plano ativo.'
        : 'Igreja criada com sucesso! Bem-vindo à One Elo.',
      ...session,
      checkout,
    };
  }
}
