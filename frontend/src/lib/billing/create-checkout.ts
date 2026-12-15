import "server-only";

import { randomUUID } from "node:crypto";

import {
  normalizeCheckoutPaymentMethod,
  validateCheckoutPaymentMethod,
} from "@/lib/billing/billing-input";
import { getBillablePlan, isSubscriptionPlanId } from "@/lib/billing/plan-catalog";
import {
  promoErrorMessage,
  validatePromoForCheckout,
} from "@/lib/billing/promo-codes";
import { consumeBillingCheckoutAttempt } from "@/lib/billing/rate-limit";
import { createPayEurasiaPayment } from "@/lib/payeurasia/client";
import { payEurasiaConfigFromEnv } from "@/lib/payeurasia/config";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";

const DEFAULT_PAYMENT_METHOD = "bkash";

export type StartCheckoutInput = {
  userId: string;
  planId: string;
  method?: string;
  promoCode?: string;
};

export type StartCheckoutResult =
  | {
      ok: true;
      checkoutReference: string;
      paymentId: string;
      amountBdt: number;
      listAmountBdt: number;
      promoCode?: string;
      promoPercentOff?: number;
      nextAction?: unknown;
    }
  | { ok: false; status: number; error: string };

export async function startProCheckout(input: StartCheckoutInput): Promise<StartCheckoutResult> {
  if (!isSubscriptionPlanId(input.planId)) {
    return { ok: false, status: 400, error: "Unknown plan." };
  }

  const plan = getBillablePlan(input.planId);
  if (!plan) {
    return { ok: false, status: 400, error: "Unknown plan." };
  }

  if (!payEurasiaConfigFromEnv()) {
    return { ok: false, status: 503, error: "Checkout is not available yet." };
  }

  if (!consumeBillingCheckoutAttempt(input.userId)) {
    return { ok: false, status: 429, error: "Too many checkout attempts. Try again later." };
  }

  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return { ok: false, status: 503, error: "Billing is not configured." };
  }

  let chargeBdt = plan.amountBdt;
  let chargeMinor = plan.amountMinor;
  let promoMetadata: Record<string, unknown> = {};

  if (input.promoCode?.trim()) {
    const promoResult = await validatePromoForCheckout(service, {
      code: input.promoCode,
      userId: input.userId,
      plan,
    });
    if (!promoResult.ok) {
      return { ok: false, status: 400, error: promoErrorMessage(promoResult.reason) };
    }
    chargeBdt = promoResult.applied.amountBdt;
    chargeMinor = promoResult.applied.amountMinor;
    promoMetadata = {
      promo_code: promoResult.applied.code,
      promo_code_id: promoResult.applied.promoId,
      promo_percent_off: promoResult.applied.percentOff,
      original_amount_bdt: promoResult.applied.originalAmountBdt,
      original_amount_minor: promoResult.applied.originalAmountMinor,
    };
  }

  const checkoutReference = randomUUID();
  const gatewayReference = `kn_${checkoutReference}`;

  const { error: insertError } = await service.from("payment_transactions").insert({
    user_id: input.userId,
    checkout_reference: checkoutReference,
    provider: "payeurasia",
    provider_trx_id: null,
    amount_bdt: chargeBdt,
    currency: "BDT",
    status: "pending",
    metadata: {
      kind: "pro_checkout",
      plan: plan.id,
      amount_bdt: chargeBdt,
      amount_minor: chargeMinor,
      ...promoMetadata,
    },
  });

  if (insertError) {
    return { ok: false, status: 500, error: "Could not start checkout." };
  }

  const rawMethod = input.method?.trim() || DEFAULT_PAYMENT_METHOD;
  const methodCheck = validateCheckoutPaymentMethod(rawMethod);
  if (!methodCheck.ok) {
    return { ok: false, status: 400, error: methodCheck.message };
  }
  const method = normalizeCheckoutPaymentMethod(rawMethod);
  const payment = await createPayEurasiaPayment({
    amountMinor: chargeMinor,
    currency: "BDT",
    method,
    reference: gatewayReference,
    callbackUrl: payEurasiaConfigFromEnv()!.callbackUrl,
  });

  if (!payment.ok) {
    await service
      .from("payment_transactions")
      .update({ status: "failed" })
      .eq("checkout_reference", checkoutReference)
      .eq("status", "pending");
    return { ok: false, status: payment.status, error: payment.detail };
  }

  await service
    .from("payment_transactions")
    .update({ provider_trx_id: payment.paymentId })
    .eq("checkout_reference", checkoutReference)
    .eq("status", "pending");

  return {
    ok: true,
    checkoutReference,
    paymentId: payment.paymentId,
    amountBdt: chargeBdt,
    listAmountBdt: plan.amountBdt,
    promoCode:
      typeof promoMetadata.promo_code === "string" ? promoMetadata.promo_code : undefined,
    promoPercentOff:
      typeof promoMetadata.promo_percent_off === "number"
        ? promoMetadata.promo_percent_off
        : undefined,
    nextAction: payment.nextAction,
  };
}