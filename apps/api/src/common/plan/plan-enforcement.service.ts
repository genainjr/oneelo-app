import { Injectable, NotFoundException } from '@nestjs/common';
import { Plano, Role, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  getPlanCapabilities,
  throwPlanFeatureRestricted,
  throwPlanLimitReached,
  type PlanCapabilities,
  type PlanFeatureKey,
} from '../utils/tenant-plan';

export interface TenantPlanSnapshot {
  id: string;
  plano: Plano;
  limiteMembros: number;
  capabilities: PlanCapabilities;
}

type PrismaLike = Pick<PrismaService, 'tenant' | 'user' | 'ministerio'>;

@Injectable()
export class PlanEnforcementService {
  constructor(private readonly prisma: PrismaService) {}

  async getTenantPlanOrThrow(
    tenantId: string,
    db: PrismaLike = this.prisma,
  ): Promise<TenantPlanSnapshot> {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, plano: true, limiteMembros: true },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant não encontrado.');
    }

    return {
      id: tenant.id,
      plano: tenant.plano,
      limiteMembros: tenant.limiteMembros,
      capabilities: getPlanCapabilities(tenant.plano, tenant.limiteMembros),
    };
  }

  async assertFeatureEnabled(
    tenantId: string,
    feature: PlanFeatureKey,
    options?: { message?: string; db?: PrismaLike },
  ): Promise<TenantPlanSnapshot> {
    const snapshot = await this.getTenantPlanOrThrow(tenantId, options?.db);
    if (!snapshot.capabilities[feature]) {
      throwPlanFeatureRestricted(feature, { message: options?.message });
    }
    return snapshot;
  }

  async assertCanAddAdminStaffUser(
    tenantId: string,
    options?: { excludeUserId?: string; db?: PrismaLike },
  ): Promise<TenantPlanSnapshot> {
    const db = options?.db ?? this.prisma;
    const snapshot = await this.getTenantPlanOrThrow(tenantId, db);
    const max = snapshot.capabilities.maxAdminStaffUsers;

    if (max === null) {
      return snapshot;
    }

    const current = await db.user.count({
      where: {
        tenantId,
        role: { in: [Role.ADMIN, Role.STAFF] },
        OR: [
          { status: UserStatus.PENDING },
          { ativo: true, status: { not: UserStatus.DISABLED } },
        ],
        ...(options?.excludeUserId ? { NOT: { id: options.excludeUserId } } : {}),
      },
    });

    if (current >= max) {
      throwPlanLimitReached({
        limit: 'maxAdminStaffUsers',
        current,
        max,
        currentPlan: snapshot.plano,
      });
    }

    return snapshot;
  }

  async assertCanAddActiveMinistry(
    tenantId: string,
    options?: { excludeMinistryId?: string; db?: PrismaLike },
  ): Promise<TenantPlanSnapshot> {
    const db = options?.db ?? this.prisma;
    const snapshot = await this.getTenantPlanOrThrow(tenantId, db);
    const max = snapshot.capabilities.maxActiveMinistries;

    if (max === null) {
      return snapshot;
    }

    const current = await db.ministerio.count({
      where: {
        tenantId,
        ativo: true,
        ...(options?.excludeMinistryId
          ? { NOT: { id: options.excludeMinistryId } }
          : {}),
      },
    });

    if (current >= max) {
      throwPlanLimitReached({
        limit: 'maxActiveMinistries',
        current,
        max,
        currentPlan: snapshot.plano,
      });
    }

    return snapshot;
  }
}
