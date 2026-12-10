import { Reflector } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { BillingController } from './billing.controller';
import { CheckoutDto } from './dto/checkout.dto';

describe('BillingController (RBAC e DTO)', () => {
  it('exige Role.ADMIN em nível de classe no BillingController', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, BillingController);
    expect(roles).toEqual([Role.ADMIN]);

    const guard = new RolesGuard(new Reflector());
    const makeCtx = (role: Role) =>
      ({
        getHandler: () => BillingController.prototype.getSubscription,
        getClass: () => BillingController,
        switchToHttp: () => ({
          getRequest: () => ({ user: { role } }),
        }),
      }) as never;

    expect(guard.canActivate(makeCtx(Role.ADMIN))).toBe(true);
    expect(() => guard.canActivate(makeCtx(Role.STAFF))).toThrow();
    expect(() => guard.canActivate(makeCtx(Role.BASIC))).toThrow();
  });

  it('rejeita tenantId injetado no body via ValidationPipe global', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });

    await expect(
      pipe.transform(
        {
          plano: 'BASICO',
          ciclo: 'MENSAL',
          acceptContract: true,
          tenantId: 'outro-tenant',
        },
        { type: 'body', metatype: CheckoutDto },
      ),
    ).rejects.toThrow();
  });
});
