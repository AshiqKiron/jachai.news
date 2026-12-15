import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  MAX_PROMO_CODE_LENGTH,
  MIN_PROMO_CODE_LENGTH,
  validatePromoCodeInput,
} from "@/lib/billing/billing-input";
import type { BillablePlan } from "@/lib/billing/plan-catalog";
import type { Database, SubscriptionPlan } from "@/lib/database.types";

type PromoRow = Database["public"]["Tables"]["promo_codes"]["Row"];

export type AppliedPromo = {
  promoId: string;
  code: string;
  percentOff: number;
  originalAmountBdt: number;
  originalAmountMinor: number;
  amountBdt: number;
  amountMinor: number;
};

export type PromoValidationError =
  | "not_found"
  | "inactive"
  | "not_started"
  | "expired"
  | "plan_not_eligible"
  | "max_redemptions"
  | "already_used";

const ERROR_MESSAGES: Record<PromoValidationError, string> = {
  not_found: "That promo code is not valid.",
  inactive: "This promo code is no longer active.",
  not_started: "This promo code is not valid yet.",
  expired: "This promo code has expired.",
  plan_not_eligible: "This promo code does not apply to the selected plan.",
  max_redemptions: "This promo code has reached its usage limit.",
  already_used: "You have already used this promo code.",
};

export function normalizePromoCode(raw: string): string {
  const checked = validatePromoCodeInput(raw);
  return checked.ok ? checked.code : raw.trim().toUpperCase();
}

export function promoErrorMessage(reason: PromoValidationError): string {
  return ERROR_MESSAGES[reason];
}

export function applyPercentDiscount(
  plan: BillablePlan,
  percentOff: number,
): Pick<AppliedPromo, "originalAmountBdt" | "originalAmountMinor" | "amountBdt" | "amountMinor"> {
  const originalAmountBdt = plan.amountBdt;
  const originalAmountMinor = plan.amountMinor;
  const amountBdt = Math.max(1, Math.round((originalAmountBdt * (100 - percentOff)) / 100));
  const amountMinor = amountBdt * 100;
  return { originalAmountBdt, originalAmountMinor, amountBdt, amountMinor };
}

function planAllowed(row: PromoRow, planId: SubscriptionPlan): boolean {
  if (!row.allowed_plans || row.allowed_plans.length === 0) return true;
  return row.allowed_plans.includes(planId);
}

function windowError(row: PromoRow, now: Date): PromoValidationError | null {
  if (row.valid_from && now < new Date(row.valid_from)) return "not_started";
  if (row.valid_until && now >= new Date(row.valid_until)) return "expired";
  return null;
}

export async function validatePromoForCheckout(
  service: SupabaseClient<Database>,
  input: { code: string; userId: string; plan: BillablePlan },
): Promise<
  | { ok: true; promo: PromoRow; applied: AppliedPromo }
  | { ok: false; reason: PromoValidationError }
> {
  const checked = validatePromoCodeInput(input.code);
  if (!checked.ok) {
    return { ok: false, reason: "not_found" };
  }
  const normalized = checked.code;
  if (
    normalized.length < MIN_PROMO_CODE_LENGTH ||
    normalized.length > MAX_PROMO_CODE_LENGTH
  ) {
    return { ok: false, reason: "not_found" };
  }

  const { data: row, error } = await service
    .from("promo_codes")
    .select("*")
    .eq("code", normalized)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, reason: "not_found" };
  }

  const promo = row as PromoRow;
  const now = new Date();

  if (!promo.is_active) return { ok: false, reason: "inactive" };
  const window = windowError(promo, now);
  if (window) return { ok: false, reason: window };
  if (!planAllowed(promo, input.plan.id)) return { ok: false, reason: "plan_not_eligible" };
  if (
    promo.max_redemptions !== null &&
    promo.redemption_count >= promo.max_redemptions
  ) {
    return { ok: false, reason: "max_redemptions" };
  }

  const { data: prior } = await service
    .from("promo_code_redemptions")
    .select("id")
    .eq("promo_code_id", promo.id)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (prior) return { ok: false, reason: "already_used" };

  const pricing = applyPercentDiscount(input.plan, promo.percent_off);
  const applied: AppliedPromo = {
    promoId: promo.id,
    code: promo.code,
    percentOff: promo.percent_off,
    ...pricing,
  };

  return { ok: true, promo, applied };
}

/** Re-check promo at webhook fulfillment (race-safe against limits). */
export async function validatePromoForFulfillment(
  service: SupabaseClient<Database>,
  input: { promoId: string; userId: string; planId: SubscriptionPlan },
): Promise<{ ok: true } | { ok: false; reason: PromoValidationError }> {
  const { data: row, error } = await service
    .from("promo_codes")
    .select("*")
    .eq("id", input.promoId)
    .maybeSingle();

  if (error || !row) return { ok: false, reason: "not_found" };
  const promo = row as PromoRow;
  const now = new Date();

  if (!promo.is_active) return { ok: false, reason: "inactive" };
  const window = windowError(promo, now);
  if (window) return { ok: false, reason: window };
  if (!planAllowed(promo, input.planId)) return { ok: false, reason: "plan_not_eligible" };
  if (
    promo.max_redemptions !== null &&
    promo.redemption_count >= promo.max_redemptions
  ) {
    return { ok: false, reason: "max_redemptions" };
  }

  const { data: prior } = await service
    .from("promo_code_redemptions")
    .select("id")
    .eq("promo_code_id", promo.id)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (prior) return { ok: false, reason: "already_used" };
  return { ok: true };
}

export async function recordPromoRedemption(
  service: SupabaseClient<Database>,
  input: {
    promoId: string;
    userId: string;
    checkoutReference: string;
    paymentTransactionId: string;
  },
): Promise<boolean> {
  const { data: promo, error: promoError } = await service
    .from("promo_codes")
    .select("id, redemption_count, max_redemptions")
    .eq("id", input.promoId)
    .maybeSingle();

  if (promoError || !promo) return false;
  if (
    promo.max_redemptions !== null &&
    promo.redemption_count >= promo.max_redemptions
  ) {
    return false;
  }

  const { error: insertError } = await service.from("promo_code_redemptions").insert({
    promo_code_id: input.promoId,
    user_id: input.userId,
    checkout_reference: input.checkoutReference,
    payment_transaction_id: input.paymentTransactionId,
  });

  if (insertError) {
    if (insertError.code === "23505") return false;
    return false;
  }

  const nextCount = promo.redemption_count + 1;
  const { error: bumpError } = await service
    .from("promo_codes")
    .update({ redemption_count: nextCount })
    .eq("id", input.promoId)
    .eq("redemption_count", promo.redemption_count);

  return !bumpError;
}

export function generatePromoCodeValue(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 8; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `KN-${suffix}`;
}