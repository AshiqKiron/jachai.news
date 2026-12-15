import { NextResponse } from "next/server";

import { listAdminBillingSubscribers } from "@/lib/admin-billing-subscribers";
import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";

export async function GET() {
  const unauthorized = await requireAdminRouteAuthorized();
  if (unauthorized) return unauthorized;

  try {
    const payload = await listAdminBillingSubscribers();
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load subscribers.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}