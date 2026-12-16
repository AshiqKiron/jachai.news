import "server-only";

import type { SubscriptionPlan } from "@/lib/database.types";
import type { AdminPromoCodeRecord, AdminPromoCodesListResponse } from "@/lib/admin-promo-types";
import {
  generatePromoCodeValue,
  normalizePromoCode,
} from "@/lib/billing/promo-codes";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";

export type { AdminPromoCodeRecord, AdminPromoCodesListResponse } from "@/lib/admin-promo-types";

export type CreatePromoCodeInput = {
  code?: string;
  label?: string;
  percentOff: number;
  maxRedemptions?: number | null;
  allowedPlans?: SubscriptionPlan[] | null;
  validFrom?: string | null;
  validUntil?: string | null;
};

function mapRow(row: {
  id: string;
  code: string;
  label: string;
  percent_off: number;
  max_redemptions: number | null;
  redemption_count: number;
  allowed_plans: SubscriptionPlan[] | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}): AdminPromoCodeRecord {
  return {
    id: row.id,
    code: row.code,
    label: row.label,
    percentOff: row.percent_off,
    maxRedemptions: row.max_redemptions,
    redemptionCount: row.redemption_count,
    allowedPlans: row.allowed_plans,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listAdminPromoCodes(): Promise<AdminPromoCodesListResponse> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return { configured: false, codes: [], error: "SUPABASE_SERVICE_ROLE_KEY is not set." };
  }

  try {
    const { data, error } = await service
      .from("promo_codes")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      let hint = "";
      if (error.message.includes("promo_codes") && error.message.includes("schema cache")) {
        hint =
          " Apply migration supabase/migrations/20251215120000_promo_codes.sql (supabase db push).";
      } else if (
        error.message.toLowerCase().includes("permission denied") &&
        error.message.includes("promo_codes")
      ) {
        hint =
          " Apply supabase/migrations/20251216140000_promo_codes_service_role_grants.sql (npm run apply:supabase-sql).";
      }
      return { configured: true, codes: [], error: `${error.message}${hint}` };
    }

    return {
      configured: true,
      codes: (data ?? []).map((row) => mapRow(row as Parameters<typeof mapRow>[0])),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load promo codes.";
    return { configured: true, codes: [], error: message };
  }
}

export async function createAdminPromoCode(
  input: CreatePromoCodeInput,
): Promise<{ ok: true; code: AdminPromoCodeRecord } | { ok: false; error: string }> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return { ok: false, error: "Billing is not configured." };
  }

  if (!Number.isFinite(input.percentOff) || input.percentOff < 1 || input.percentOff > 100) {
    return { ok: false, error: "Discount must be between 1% and 100%." };
  }

  let code = input.code?.trim() ? normalizePromoCode(input.code) : generatePromoCodeValue();
  if (code.length < 3 || code.length > 32) {
    return { ok: false, error: "Code must be 3–32 characters." };
  }

  if (
    input.maxRedemptions !== undefined &&
    input.maxRedemptions !== null &&
    (!Number.isInteger(input.maxRedemptions) || input.maxRedemptions < 1)
  ) {
    return { ok: false, error: "Max redemptions must be a positive integer." };
  }

  const label = (input.label ?? "").trim().slice(0, 120);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await service
      .from("promo_codes")
      .insert({
        code,
        label,
        percent_off: Math.round(input.percentOff),
        max_redemptions: input.maxRedemptions ?? null,
        allowed_plans:
          input.allowedPlans && input.allowedPlans.length > 0 ? input.allowedPlans : null,
        valid_from: input.validFrom ?? null,
        valid_until: input.validUntil ?? null,
        is_active: true,
      })
      .select("*")
      .single();

    if (!error && data) {
      return { ok: true, code: mapRow(data as Parameters<typeof mapRow>[0]) };
    }

    if (error?.code === "23505" && !input.code?.trim()) {
      code = generatePromoCodeValue();
      continue;
    }

    if (error?.code === "23505") {
      return { ok: false, error: "That promo code already exists." };
    }

    return { ok: false, error: error?.message ?? "Could not create promo code." };
  }

  return { ok: false, error: "Could not generate a unique promo code." };
}

export async function patchAdminPromoCode(
  id: string,
  input: { isActive?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return { ok: false, error: "Billing is not configured." };
  }

  const patch: { is_active?: boolean } = {};
  if (input.isActive !== undefined) patch.is_active = input.isActive;

  if (!Object.keys(patch).length) {
    return { ok: false, error: "Nothing to update." };
  }

  const { error } = await service.from("promo_codes").update(patch).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}