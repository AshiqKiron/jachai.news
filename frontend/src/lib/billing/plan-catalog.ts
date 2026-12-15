import "server-only";

import {
  SUBSCRIPTION_PLANS,
  type SubscriptionInterval,
  type SubscriptionPlan,
} from "@/lib/subscription-plans";

export type BillablePlan = SubscriptionPlan & {
  /** PayEurasia amount in minor units (poisha — 1 BDT = 100). */
  amountMinor: number;
};

const BDT_MINOR_PER_UNIT = 100;

const PLAN_BY_ID = new Map(
  SUBSCRIPTION_PLANS.map((plan) => {
    const billable: BillablePlan = {
      ...plan,
      amountMinor: plan.amountBdt * BDT_MINOR_PER_UNIT,
    };
    return [plan.id, billable] as const;
  }),
);

/** Resolve price from the server catalog only — never trust client-supplied amounts. */
export function getBillablePlan(planId: string): BillablePlan | null {
  if (!planId) return null;
  return PLAN_BY_ID.get(planId as SubscriptionInterval) ?? null;
}

export function isSubscriptionPlanId(value: string): value is SubscriptionInterval {
  return PLAN_BY_ID.has(value as SubscriptionInterval);
}