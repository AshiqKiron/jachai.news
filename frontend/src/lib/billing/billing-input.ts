/** Client + server validation for billing checkout and promo fields. */

import {
  SUBSCRIPTION_PLANS,
  type SubscriptionInterval,
} from "@/lib/subscription-plans";
import { stripHtmlTags, stripInvisibleAndControls } from "@/lib/text-input";

export const MIN_PROMO_CODE_LENGTH = 3;
export const MAX_PROMO_CODE_LENGTH = 32;

export const ALLOWED_CHECKOUT_METHODS = new Set(["bkash", "nagad", "bank"]);

const VALID_PLAN_IDS = new Set(SUBSCRIPTION_PLANS.map((p) => p.id));

/** Client → server checkout body. Price and plan amounts are never accepted from the browser. */
export type CheckoutRequestBody = {
  plan: SubscriptionInterval;
  method?: string;
  promoCode?: string;
};

function isSubscriptionPlanId(value: string): value is SubscriptionInterval {
  return VALID_PLAN_IDS.has(value as SubscriptionInterval);
}

const PROMO_CODE_PATTERN = /^[A-Z0-9-]+$/;
const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GATEWAY_TRX_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export type BillingInputValidation = { ok: true } | { ok: false; message: string };

export type PromoCodeValidation =
  | { ok: true; code: string }
  | { ok: false; message: string };

function promoRawToNormalized(raw: string): string {
  return stripInvisibleAndControls(stripHtmlTags(raw)).trim().toUpperCase();
}

export function validatePromoCodeInput(raw: string): PromoCodeValidation {
  const normalized = promoRawToNormalized(raw);
  if (!normalized) {
    return { ok: false, message: "Promo code is required." };
  }
  if (normalized.length < MIN_PROMO_CODE_LENGTH) {
    return { ok: false, message: "Promo code is too short." };
  }
  if (normalized.length > MAX_PROMO_CODE_LENGTH) {
    return { ok: false, message: "Promo code is too long." };
  }
  if (!PROMO_CODE_PATTERN.test(normalized)) {
    return {
      ok: false,
      message: "Promo code can only include letters, numbers, and hyphens.",
    };
  }
  return { ok: true, code: normalized };
}

/** Optional promo on checkout — empty/whitespace is allowed. */
export function validateOptionalPromoCode(
  raw: string | undefined,
): { ok: true; code?: string } | { ok: false; message: string } {
  if (raw === undefined || !raw.trim()) {
    return { ok: true };
  }
  const checked = validatePromoCodeInput(raw);
  if (!checked.ok) return checked;
  return { ok: true, code: checked.code };
}

export function validateCheckoutPaymentMethod(method: string): BillingInputValidation {
  const normalized = stripInvisibleAndControls(method).trim().toLowerCase();
  if (!normalized) {
    return { ok: false, message: "Invalid payment method." };
  }
  if (!ALLOWED_CHECKOUT_METHODS.has(normalized)) {
    return { ok: false, message: "Unsupported payment method." };
  }
  return { ok: true };
}

export function normalizeCheckoutPaymentMethod(method: string): string {
  return stripInvisibleAndControls(method).trim().toLowerCase();
}

export function isCheckoutReferenceUuid(value: string): boolean {
  return UUID_V4_PATTERN.test(value.trim());
}

export function parseGatewayTransactionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = stripInvisibleAndControls(value).trim();
  if (!cleaned || !GATEWAY_TRX_ID_PATTERN.test(cleaned)) return null;
  return cleaned;
}

export function parseGatewayCurrency(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = stripInvisibleAndControls(value).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(cleaned)) return null;
  return cleaned;
}

const CHECKOUT_FORBIDDEN_KEYS = new Set([
  "amount",
  "amount_bdt",
  "amountMinor",
  "price",
  "currency",
  "status",
]);

export function parseCheckoutRequestBody(body: unknown):
  | { ok: true; plan: SubscriptionInterval; method?: string; promoCode?: string }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  for (const key of CHECKOUT_FORBIDDEN_KEYS) {
    if (key in record) {
      return { ok: false, error: "Price and payment status must not be sent from the client." };
    }
  }

  const plan = record.plan;
  if (typeof plan !== "string" || !plan.length) {
    return { ok: false, error: "plan is required." };
  }
  const planId = stripInvisibleAndControls(plan).trim();
  if (!isSubscriptionPlanId(planId)) {
    return { ok: false, error: "Unknown plan." };
  }

  let method: string | undefined;
  if (record.method !== undefined) {
    if (typeof record.method !== "string") {
      return { ok: false, error: "Invalid payment method." };
    }
    const methodCheck = validateCheckoutPaymentMethod(record.method);
    if (!methodCheck.ok) {
      return { ok: false, error: methodCheck.message };
    }
    method = normalizeCheckoutPaymentMethod(record.method);
  }

  let promoCode: string | undefined;
  if (record.promoCode !== undefined) {
    if (typeof record.promoCode !== "string") {
      return { ok: false, error: "Invalid promo code." };
    }
    const promoCheck = validateOptionalPromoCode(record.promoCode);
    if (!promoCheck.ok) {
      return { ok: false, error: promoCheck.message };
    }
    promoCode = promoCheck.code;
  }

  return { ok: true, plan: planId, method, promoCode };
}

export function parsePromoValidateRequestBody(body: unknown):
  | { ok: true; plan: SubscriptionInterval; promoCode: string }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const plan = record.plan;
  if (typeof plan !== "string" || !plan.length) {
    return { ok: false, error: "Unknown plan." };
  }
  const planId = stripInvisibleAndControls(plan).trim();
  if (!isSubscriptionPlanId(planId)) {
    return { ok: false, error: "Unknown plan." };
  }

  if (typeof record.promoCode !== "string") {
    return { ok: false, error: "Promo code is required." };
  }
  const promoCheck = validatePromoCodeInput(record.promoCode);
  if (!promoCheck.ok) {
    return { ok: false, error: promoCheck.message };
  }

  return { ok: true, plan: planId, promoCode: promoCheck.code };
}

/** Keep typed promo input to safe characters while typing (uppercase alphanumeric + hyphen). */
export function filterPromoCodeKeystroke(value: string): string {
  return stripInvisibleAndControls(stripHtmlTags(value))
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, MAX_PROMO_CODE_LENGTH);
}