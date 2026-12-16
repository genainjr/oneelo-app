import { BillingCycle } from '@prisma/client';
import { MIN_CHARGE_VALUE } from './billing.constants';

const MS_PER_DAY = 86_400_000;

export function getCycleTotalDays(cycle: BillingCycle): number {
  return cycle === BillingCycle.ANUAL ? 365 : 30;
}

export function addBillingCycle(base: Date, cycle: BillingCycle): Date {
  const next = new Date(base.getTime());
  if (cycle === BillingCycle.ANUAL) {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}

export function calculateUpgradeProration(params: {
  currentPlanValue: number;
  newPlanValue: number;
  currentPeriodEnd: Date;
  cycle: BillingCycle;
  now?: Date;
}): {
  chargeAmount: number;
  shouldCharge: boolean;
  remainingDays: number;
  totalDays: number;
} {
  const now = params.now ?? new Date();
  const totalDays = getCycleTotalDays(params.cycle);
  const diffMs = Math.max(0, params.currentPeriodEnd.getTime() - now.getTime());
  const remainingDays = Math.min(totalDays, Math.ceil(diffMs / MS_PER_DAY));
  const diffValue = Math.max(0, params.newPlanValue - params.currentPlanValue);
  const raw = (diffValue * remainingDays) / totalDays;
  const chargeAmount = Math.round(raw * 100) / 100;

  return {
    chargeAmount,
    shouldCharge: chargeAmount >= MIN_CHARGE_VALUE,
    remainingDays,
    totalDays,
  };
}
