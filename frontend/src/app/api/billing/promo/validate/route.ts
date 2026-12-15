import { NextResponse } from "next/server";

import { parsePromoValidateRequestBody } from "@/lib/billing/billing-input";
import { getBillablePlan } from "@/lib/billing/plan-catalog";
import { promoErrorMessage, validatePromoForCheckout } from "@/lib/billing/promo-codes";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";
import { createServerSupabaseClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Auth is not configured." }, { status: 503 });
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = parsePromoValidateRequestBody(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const billable = getBillablePlan(parsed.plan);
  if (!billable) {
    return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
  }

  const service = createServiceRoleSupabaseClient();
  if (!service) {
    return NextResponse.json({ error: "Billing is not configured." }, { status: 503 });
  }

  const result = await validatePromoForCheckout(service, {
    code: parsed.promoCode,
    userId: user.id,
    plan: billable,
  });

  if (!result.ok) {
    return NextResponse.json({ error: promoErrorMessage(result.reason) }, { status: 400 });
  }

  return NextResponse.json({
    code: result.applied.code,
    percentOff: result.applied.percentOff,
    listAmountBdt: result.applied.originalAmountBdt,
    amountBdt: result.applied.amountBdt,
    plan: parsed.plan,
  });
}