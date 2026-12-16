import { BillingCycle } from '@prisma/client';
import { calculateUpgradeProration } from './billing-proration.util';

describe('billing-proration.util', () => {
  it('calcula diferença pró-rata proporcional aos dias restantes no ciclo mensal', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    const currentPeriodEnd = new Date('2026-12-25T12:00:00Z'); // 15 dias restantes de 30
    const result = calculateUpgradeProration({
      currentPlanValue: 89,
      newPlanValue: 149,
      currentPeriodEnd,
      cycle: BillingCycle.MENSAL,
      now,
    });

    expect(result.remainingDays).toBe(15);
    expect(result.totalDays).toBe(30);
    expect(result.chargeAmount).toBe(30);
    expect(result.shouldCharge).toBe(true);
  });

  it('arredonda para 2 casas decimais no ciclo anual', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const currentPeriodEnd = new Date('2027-06-01T00:00:00Z'); // 182 dias de 365
    const result = calculateUpgradeProration({
      currentPlanValue: 888,
      newPlanValue: 1488,
      currentPeriodEnd,
      cycle: BillingCycle.ANUAL,
      now,
    });

    expect(result.chargeAmount).toBe(299.18);
    expect(result.shouldCharge).toBe(true);
  });

  it('não gera cobrança avulsa quando diferença é menor que R$ 5,00 (mínimo Asaas)', () => {
    const now = new Date('2026-12-28T00:00:00Z');
    const currentPeriodEnd = new Date('2026-12-30T00:00:00Z'); // 2 dias de 30 -> (60*2)/30 = 4.00
    const result = calculateUpgradeProration({
      currentPlanValue: 89,
      newPlanValue: 149,
      currentPeriodEnd,
      cycle: BillingCycle.MENSAL,
      now,
    });

    expect(result.chargeAmount).toBe(4);
    expect(result.shouldCharge).toBe(false);
  });
});
