import "server-only";

import { isCheckoutReferenceUuid } from "@/lib/billing/billing-input";
import { getBillablePlan, isSubscriptionPlanId } from "@/lib/billing/plan-catalog";
import type { Database, SubscriptionPlan } from "@/lib/database.types";
import { recordPromoRedemption, validatePromoForFulfillment } from "@/lib/billing/promo-codes";
import { planRenews, subscriptionPeriodEnd } from "@/lib/subscription-plans";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";

type PaymentRow = Database["public"]["Tables"]["payment_transactions"]["Row"];

type PaymentMetadata = {
  kind?: string;
  plan?: string;
  amount_minor?: number;
  amount_bdt?: number;
  promo_code_id?: string;
  promo_code?: string;
};

export type FulfillPaymentResult =
  | { ok: true; alreadyFulfilled: boolean }
  | { ok: false; reason: string };

function parseMetadata(row: PaymentRow): PaymentMetadata {
  const raw = row.metadata;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as PaymentMetadata;
}

function buildActiveSubscriptionRow(
  userId: string,
  plan: SubscriptionPlan,
): Database["public"]["Tables"]["subscriptions"]["Insert"] {
  const start = new Date();
  const end = subscriptionPeriodEnd(start, plan);
  return {
    user_id: userId,
    plan,
    status: "active",
    current_period_start: start.toISOString(),
    current_period_end: end.toISOString(),
    cancel_at_period_end: !planRenews(plan),
  };
}

/**
 * Grant Pro only after a verified gateway payment. Idempotent per provider_trx_id and checkout_reference.
 */
export async function fulfillVerifiedPayment(input: {
  checkoutReference: string;
  providerTrxId: string;
  amountMinor: number;
  currency: string;
}): Promise<FulfillPaymentResult> {
  const checkoutReference = input.checkoutReference.trim();
  if (!isCheckoutReferenceUuid(checkoutReference)) {
    return { ok: false, reason: "unknown_checkout_reference" };
  }

  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return { ok: false, reason: "billing_service_unavailable" };
  }

  const { data: byTrx } = await service
    .from("payment_transactions")
    .select("*")
    .eq("provider", "payeurasia")
    .eq("provider_trx_id", input.providerTrxId)
    .maybeSingle();

  if (byTrx?.status === "completed") {
    return { ok: true, alreadyFulfilled: true };
  }

  const { data: pending, error: pendingError } = await service
    .from("payment_transactions")
    .select("*")
    .eq("checkout_reference", checkoutReference)
    .maybeSingle();

  if (pendingError) {
    return { ok: false, reason: "pending_lookup_failed" };
  }
  if (!pending) {
    return { ok: false, reason: "unknown_checkout_reference" };
  }

  if (pending.status === "completed") {
    return { ok: true, alreadyFulfilled: true };
  }

  const metadata = parseMetadata(pending);
  if (metadata.kind !== "pro_checkout") {
    return { ok: false, reason: "invalid_checkout_kind" };
  }

  const planId = metadata.plan;
  if (!planId || !isSubscriptionPlanId(planId)) {
    return { ok: false, reason: "invalid_checkout_plan" };
  }

  const catalog = getBillablePlan(planId);
  if (!catalog) {
    return { ok: false, reason: "invalid_checkout_plan" };
  }

  if (input.currency.toUpperCase() !== "BDT") {
    return { ok: false, reason: "currency_mismatch" };
  }

  const expectedMinor =
    typeof metadata.amount_minor === "number" ? metadata.amount_minor : catalog.amountMinor;
  const expectedBdt =
    typeof metadata.amount_bdt === "number" ? metadata.amount_bdt : catalog.amountBdt;

  if (input.amountMinor !== expectedMinor) {
    return { ok: false, reason: "amount_mismatch" };
  }

  if (expectedMinor < 100 || expectedBdt < 1) {
    return { ok: false, reason: "amount_metadata_mismatch" };
  }

  const promoId = typeof metadata.promo_code_id === "string" ? metadata.promo_code_id : null;
  if (promoId) {
    const promoOk = await validatePromoForFulfillment(service, {
      promoId,
      userId: pending.user_id,
      planId,
    });
    if (!promoOk.ok) {
      return { ok: false, reason: `promo_${promoOk.reason}` };
    }
  }

  const userId = pending.user_id;

  const { error: paymentUpdateError } = await service
    .from("payment_transactions")
    .update({
      status: "completed",
      provider_trx_id: input.providerTrxId,
      amount_bdt: expectedBdt,
    })
    .eq("id", pending.id)
    .eq("status", "pending");

  if (paymentUpdateError) {
    const { data: raced } = await service
      .from("payment_transactions")
      .select("status")
      .eq("id", pending.id)
      .maybeSingle();
    if (raced?.status === "completed") {
      return { ok: true, alreadyFulfilled: true };
    }
    return { ok: false, reason: "payment_update_failed" };
  }

  const subscriptionRow = buildActiveSubscriptionRow(userId, planId);
  const { error: subError } = await service.from("subscriptions").upsert(subscriptionRow, {
    onConflict: "user_id",
  });

  if (subError) {
    return { ok: false, reason: "subscription_upsert_failed" };
  }

  if (promoId) {
    const recorded = await recordPromoRedemption(service, {
      promoId,
      userId,
      checkoutReference,
      paymentTransactionId: pending.id,
    });
    if (!recorded) {
      return { ok: false, reason: "promo_redemption_failed" };
    }
  }

  return { ok: true, alreadyFulfilled: false };
}