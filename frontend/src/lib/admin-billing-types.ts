import type { SubscriptionPlan, SubscriptionStatus } from "@/lib/database.types";

export type AdminBillingLastPayment = {
  amountBdt: number;
  status: string;
  paidAt: string;
  provider: string;
};

export type AdminBillingSubscriberRecord = {
  userId: string;
  email: string;
  displayName: string | null;
  subscriptionId: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  subscribedAt: string;
  periodStart: string;
  periodEnd: string;
  cancelAtPeriodEnd: boolean;
  isActivePro: boolean;
  lastPayment: AdminBillingLastPayment | null;
};

export type AdminBillingSubscribersListResponse = {
  subscribers: AdminBillingSubscriberRecord[];
  configured: boolean;
  error?: string;
};