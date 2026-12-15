import type { SubscriptionPlan } from "@/lib/database.types";

export type AdminPromoCodeRecord = {
  id: string;
  code: string;
  label: string;
  percentOff: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  allowedPlans: SubscriptionPlan[] | null;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminPromoCodesListResponse = {
  configured: boolean;
  codes: AdminPromoCodeRecord[];
  error?: string;
};