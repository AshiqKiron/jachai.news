import { NextResponse } from "next/server";

import { createAdminPromoCode, listAdminPromoCodes } from "@/lib/admin-promo-codes";
import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";
import type { SubscriptionPlan } from "@/lib/database.types";

const PLAN_IDS = new Set<SubscriptionPlan>(["day", "monthly", "yearly"]);

export async function GET() {
  const unauthorized = await requireAdminRouteAuthorized();
  if (unauthorized) return unauthorized;

  try {
    const payload = await listAdminPromoCodes();
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load promo codes.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  let body: {
    code?: string;
    label?: string;
    percentOff?: number;
    maxRedemptions?: number | null;
    allowedPlans?: string[] | null;
    validFrom?: string | null;
    validUntil?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof body.percentOff !== "number") {
    return NextResponse.json({ error: "percentOff is required." }, { status: 400 });
  }

  let allowedPlans: SubscriptionPlan[] | null | undefined;
  if (body.allowedPlans !== undefined && body.allowedPlans !== null) {
    if (!Array.isArray(body.allowedPlans)) {
      return NextResponse.json({ error: "allowedPlans must be an array." }, { status: 400 });
    }
    const normalized: SubscriptionPlan[] = [];
    for (const plan of body.allowedPlans) {
      if (typeof plan !== "string" || !PLAN_IDS.has(plan as SubscriptionPlan)) {
        return NextResponse.json({ error: `Unknown plan: ${String(plan)}` }, { status: 400 });
      }
      normalized.push(plan as SubscriptionPlan);
    }
    allowedPlans = normalized;
  }

  try {
    const result = await createAdminPromoCode({
      code: body.code,
      label: body.label,
      percentOff: body.percentOff,
      maxRedemptions: body.maxRedemptions,
      allowedPlans,
      validFrom: body.validFrom,
      validUntil: body.validUntil,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ code: result.code });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create promo code.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}