import { validateOptionalPromoCode, validatePromoCodeInput } from "@/lib/billing/billing-input";
import type { SubscriptionInterval } from "@/lib/subscription-plans";

export type CheckoutStartResponse = {
  checkoutReference: string;
  paymentId: string;
  amountBdt: number;
  listAmountBdt?: number;
  promoCode?: string;
  promoPercentOff?: number;
  nextAction: unknown;
};

export type PromoValidateResponse = {
  code: string;
  percentOff: number;
  listAmountBdt: number;
  amountBdt: number;
  plan: SubscriptionInterval;
};

export async function validatePromoCodeClient(
  plan: SubscriptionInterval,
  promoCode: string,
): Promise<{ ok: true; data: PromoValidateResponse } | { ok: false; message: string }> {
  const promoCheck = validatePromoCodeInput(promoCode);
  if (!promoCheck.ok) {
    return { ok: false, message: promoCheck.message };
  }

  const response = await fetch("/api/billing/promo/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan, promoCode: promoCheck.code }),
  });

  const payload = (await response.json().catch(() => ({}))) as PromoValidateResponse & {
    error?: string;
  };

  if (!response.ok) {
    return { ok: false, message: payload.error ?? "Could not apply promo code." };
  }

  if (typeof payload.amountBdt !== "number" || typeof payload.percentOff !== "number") {
    return { ok: false, message: "Invalid promo response." };
  }

  return { ok: true, data: payload };
}

export async function startProCheckoutClient(
  plan: SubscriptionInterval,
  options?: { method?: string; promoCode?: string },
): Promise<{ ok: true; data: CheckoutStartResponse } | { ok: false; message: string }> {
  const body: { plan: SubscriptionInterval; method?: string; promoCode?: string } = { plan };
  if (options?.method) body.method = options.method;
  if (options?.promoCode !== undefined) {
    const promoCheck = validateOptionalPromoCode(options.promoCode);
    if (!promoCheck.ok) {
      return { ok: false, message: promoCheck.message };
    }
    if (promoCheck.code) body.promoCode = promoCheck.code;
  }

  const response = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    checkoutReference?: string;
    paymentId?: string;
    amountBdt?: number;
    listAmountBdt?: number;
    promoCode?: string;
    promoPercentOff?: number;
    nextAction?: unknown;
  };

  if (!response.ok) {
    return { ok: false, message: payload.error ?? "Checkout failed." };
  }

  if (
    !payload.checkoutReference ||
    !payload.paymentId ||
    typeof payload.amountBdt !== "number"
  ) {
    return { ok: false, message: "Invalid checkout response." };
  }

  return {
    ok: true,
    data: {
      checkoutReference: payload.checkoutReference,
      paymentId: payload.paymentId,
      amountBdt: payload.amountBdt,
      listAmountBdt: payload.listAmountBdt,
      promoCode: payload.promoCode,
      promoPercentOff: payload.promoPercentOff,
      nextAction: payload.nextAction ?? null,
    },
  };
}