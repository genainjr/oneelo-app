import { ForbiddenException, Injectable } from '@nestjs/common';
import { GrupoMembroRole, MinistryRole, Role, StatusGrupo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtPayload } from '../types/jwt-payload.interface';

@Injectable()
export class AuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  canManageTenant(user: JwtPayload): boolean {
    return user.role === Role.ADMIN || user.role === Role.STAFF;
  }

  async isMinistryLeader(
    user: JwtPayload,
    ministerioId: string,
  ): Promise<boolean> {
    if (!user.memberId) return false;

    const membership = await this.prisma.ministerioMembro.findUnique({
      where: {
        ministerioId_membroId: {
          ministerioId,
          membroId: user.memberId,
        },
      },
    });

    return (
      membership?.role === MinistryRole.LEADER ||
      membership?.role === MinistryRole.ASSISTANT_LEADER
    );
  }

  async canManageMinistry(
    user: JwtPayload,
    ministerioId: string,
  ): Promise<boolean> {
    if (this.canManageTenant(user)) return true;
    if (user.role !== Role.BASIC) return false;
    return this.isMinistryLeader(user, ministerioId);
  }

  async assertCanManageMinistry(
    user: JwtPayload,
    ministerioId: string,
  ): Promise<void> {
    const canManage = await this.canManageMinistry(user, ministerioId);

    if (!canManage) {
      throw new ForbiddenException('Acesso negado: você não lidera este ministério.');
    }
  }

  async isGroupLeader(user: JwtPayload, grupoId: string): Promise<boolean> {
    if (!user.memberId) return false;

    const membership = await this.prisma.grupoMembro.findUnique({
      where: {
        grupoId_membroId: {
          grupoId,
          membroId: user.memberId,
        },
      },
      select: {
        ativo: true,
        role: true,
        grupo: { select: { status: true } },
      },
    });

    if (!membership?.ativo || membership.grupo?.status === StatusGrupo.ENCERRADO) {
      return false;
    }

    return (
      membership.role === GrupoMembroRole.LEADER ||
      membership.role === GrupoMembroRole.CO_LEADER
    );
  }

  async canManageGroup(user: JwtPayload, grupoId: string): Promise<boolean> {
    if (this.canManageTenant(user)) return true;
    if (user.role !== Role.BASIC) return false;
    return this.isGroupLeader(user, grupoId);
  }

  async assertCanManageGroup(user: JwtPayload, grupoId: string): Promise<void> {
    const canManage = await this.canManageGroup(user, grupoId);

    if (!canManage) {
      throw new ForbiddenException('Acesso negado: você não lidera este grupo.');
    }
  }

  async isActiveGroupParticipant(
    user: JwtPayload,
    grupoId: string,
  ): Promise<boolean> {
    if (this.canManageTenant(user)) return true;
    if (!user.memberId) return false;

    const membership = await this.prisma.grupoMembro.findUnique({
      where: {
        grupoId_membroId: {
          grupoId,
          membroId: user.memberId,
        },
      },
      select: { ativo: true },
    });

    return Boolean(membership?.ativo);
  }

  async getManagedGroupIds(user: JwtPayload): Promise<string[]> {
    if (!user.memberId) return [];

    const memberships = await this.prisma.grupoMembro.findMany({
      where: {
        membroId: user.memberId,
        ativo: true,
        role: { in: [GrupoMembroRole.LEADER, GrupoMembroRole.CO_LEADER] },
        grupo: { status: { not: StatusGrupo.ENCERRADO } },
      },
      select: { grupoId: true },
    });

    return memberships.map((m) => m.grupoId);
  }
}
