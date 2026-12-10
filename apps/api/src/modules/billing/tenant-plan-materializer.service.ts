import { Injectable } from '@nestjs/common';
import { AcaoAuditoria, Plano, StatusAssinatura } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { getDefaultStoredMemberLimit } from '../../common/utils/tenant-plan';

type PrismaLike = Pick<PrismaService, 'tenant' | 'auditLog'>;

@Injectable()
export class TenantPlanMaterializerService {
  constructor(private readonly prisma: PrismaService) {}

  async activatePlan(
    tenantId: string,
    plano: Plano,
    reason: string,
    db: PrismaLike = this.prisma,
  ): Promise<void> {
    await this.applyState(tenantId, plano, StatusAssinatura.ATIVA, reason, db);
  }

  async suspendToFree(
    tenantId: string,
    reason: string,
    db: PrismaLike = this.prisma,
  ): Promise<void> {
    await this.applyState(
      tenantId,
      Plano.GRATUITO,
      StatusAssinatura.SUSPENSA,
      reason,
      db,
    );
  }

  async endToFree(
    tenantId: string,
    reason: string,
    db: PrismaLike = this.prisma,
  ): Promise<void> {
    await this.applyState(
      tenantId,
      Plano.GRATUITO,
      StatusAssinatura.ATIVA,
      reason,
      db,
    );
  }

  private async applyState(
    tenantId: string,
    plano: Plano,
    statusAssinatura: StatusAssinatura,
    reason: string,
    db: PrismaLike,
  ): Promise<void> {
    const before = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { plano: true, limiteMembros: true, statusAssinatura: true },
    });
    if (!before) return;

    const limiteMembros = getDefaultStoredMemberLimit(plano);
    if (
      before.plano === plano &&
      before.limiteMembros === limiteMembros &&
      before.statusAssinatura === statusAssinatura
    ) {
      return;
    }

    await db.tenant.update({
      where: { id: tenantId },
      data: { plano, limiteMembros, statusAssinatura },
    });

    await db.auditLog.create({
      data: {
        tenantId,
        entidade: 'tenants',
        entidadeId: tenantId,
        acao: AcaoAuditoria.ATUALIZAR,
        payloadBefore: before,
        payloadAfter: { plano, limiteMembros, statusAssinatura, reason },
      },
    });
  }
}
