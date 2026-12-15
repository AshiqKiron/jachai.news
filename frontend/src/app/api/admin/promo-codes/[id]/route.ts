import { NextResponse } from "next/server";

import { patchAdminPromoCode } from "@/lib/admin-promo-codes";
import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }

  let body: { isActive?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const result = await patchAdminPromoCode(id, { isActive: body.isActive });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update promo code.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}