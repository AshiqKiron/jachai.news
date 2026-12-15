import { NextResponse } from "next/server";

import { parseCheckoutRequestBody } from "@/lib/billing/checkout-request";
import { startProCheckout } from "@/lib/billing/create-checkout";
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

  const parsed = parseCheckoutRequestBody(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const result = await startProCheckout({
    userId: user.id,
    planId: parsed.plan,
    method: parsed.method,
    promoCode: parsed.promoCode,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    checkoutReference: result.checkoutReference,
    paymentId: result.paymentId,
    amountBdt: result.amountBdt,
    listAmountBdt: result.listAmountBdt,
    promoCode: result.promoCode ?? null,
    promoPercentOff: result.promoPercentOff ?? null,
    nextAction: result.nextAction ?? null,
  });
}