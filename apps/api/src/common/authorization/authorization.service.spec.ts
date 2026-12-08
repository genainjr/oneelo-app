import { ForbiddenException } from '@nestjs/common';
import { GrupoMembroRole, Role, StatusGrupo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtPayload } from '../types/jwt-payload.interface';
import { AuthorizationService } from './authorization.service';

describe('AuthorizationService — Grupos (LEADER / CO_LEADER / MEMBER)', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const grupoId = '22222222-2222-4222-8222-222222222222';
  const memberId = '33333333-3333-4333-8333-333333333333';

  const makeUser = (overrides: Partial<JwtPayload> = {}): JwtPayload => ({
    sub: 'user-1',
    email: 'user@igreja.com',
    role: Role.BASIC,
    tenantId,
    memberId,
    ...overrides,
  });

  it('autoriza ADMIN e STAFF sem consultar vinculo em grupoMembro', async () => {
    const prisma = {
      grupoMembro: { findUnique: jest.fn() },
    };
    const service = new AuthorizationService(prisma as unknown as PrismaService);

    await expect(
      service.canManageGroup(makeUser({ role: Role.ADMIN }), grupoId),
    ).resolves.toBe(true);
    await expect(
      service.canManageGroup(makeUser({ role: Role.STAFF }), grupoId),
    ).resolves.toBe(true);
    await expect(
      service.assertCanManageGroup(makeUser({ role: Role.ADMIN }), grupoId),
    ).resolves.toBeUndefined();
    expect(prisma.grupoMembro.findUnique).not.toHaveBeenCalled();
  });

  it('autoriza BASIC com papel CO_LEADER ou LEADER ativo em grupo nao encerrado', async () => {
    const prisma = {
      grupoMembro: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            ativo: true,
            role: GrupoMembroRole.CO_LEADER,
            grupo: { status: StatusGrupo.ATIVO },
          })
          .mockResolvedValueOnce({
            ativo: true,
            role: GrupoMembroRole.CO_LEADER,
            grupo: { status: StatusGrupo.EM_PAUSA },
          })
          .mockResolvedValueOnce({
            ativo: true,
            role: GrupoMembroRole.LEADER,
            grupo: { status: StatusGrupo.ATIVO },
          }),
      },
    };
    const service = new AuthorizationService(prisma as unknown as PrismaService);
    const basicUser = makeUser();

    await expect(service.canManageGroup(basicUser, grupoId)).resolves.toBe(true);
    await expect(service.assertCanManageGroup(basicUser, grupoId)).resolves.toBeUndefined();
    await expect(service.isGroupLeader(basicUser, grupoId)).resolves.toBe(true);
  });

  it('bloqueia BASIC MEMBER, vinculo inativo, grupo ENCERRADO e usuario sem memberId', async () => {
    const prisma = {
      grupoMembro: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            ativo: true,
            role: GrupoMembroRole.MEMBER,
            grupo: { status: StatusGrupo.ATIVO },
          })
          .mockResolvedValueOnce({
            ativo: false,
            role: GrupoMembroRole.CO_LEADER,
            grupo: { status: StatusGrupo.ATIVO },
          })
          .mockResolvedValueOnce({
            ativo: true,
            role: GrupoMembroRole.CO_LEADER,
            grupo: { status: StatusGrupo.ENCERRADO },
          }),
      },
    };
    const service = new AuthorizationService(prisma as unknown as PrismaService);
    const basicUser = makeUser();

    await expect(service.assertCanManageGroup(basicUser, grupoId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.canManageGroup(basicUser, grupoId)).resolves.toBe(false);
    await expect(service.canManageGroup(basicUser, grupoId)).resolves.toBe(false);
    await expect(
      service.assertCanManageGroup(makeUser({ memberId: undefined }), grupoId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('retorna grupos liderados por CO_LEADER e LEADER em getManagedGroupIds', async () => {
    const prisma = {
      grupoMembro: {
        findMany: jest.fn().mockResolvedValue([{ grupoId }]),
      },
    };
    const service = new AuthorizationService(prisma as unknown as PrismaService);

    await expect(service.getManagedGroupIds(makeUser())).resolves.toEqual([grupoId]);
    expect(prisma.grupoMembro.findMany).toHaveBeenCalledWith({
      where: {
        membroId: memberId,
        ativo: true,
        role: { in: [GrupoMembroRole.LEADER, GrupoMembroRole.CO_LEADER] },
        grupo: { status: { not: StatusGrupo.ENCERRADO } },
      },
      select: { grupoId: true },
    });

    await expect(
      service.getManagedGroupIds(makeUser({ memberId: undefined })),
    ).resolves.toEqual([]);
  });
});
