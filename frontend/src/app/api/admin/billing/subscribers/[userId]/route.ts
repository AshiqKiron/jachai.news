import { NextResponse } from "next/server";

import {
  deleteAdminBillingSubscription,
  extendAdminBillingSubscription,
} from "@/lib/admin-billing-subscribers";
import { deleteAdminUser } from "@/lib/admin-users";
import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";

type RouteContext = { params: Promise<{ userId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  const { userId } = await context.params;
  if (!userId?.length) {
    return NextResponse.json({ error: "User id is required." }, { status: 400 });
  }

  let body: { action?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.action !== "extend") {
    return NextResponse.json({ error: "Unsupported action. Use action: extend." }, { status: 400 });
  }

  try {
    const subscriber = await extendAdminBillingSubscription(userId);
    return NextResponse.json({ subscriber });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not extend subscription.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  const { userId } = await context.params;
  if (!userId?.length) {
    return NextResponse.json({ error: "User id is required." }, { status: 400 });
  }

  const url = new URL(request.url);
  const deleteAccount = url.searchParams.get("account") === "1";

  try {
    if (deleteAccount) {
      await deleteAdminUser(userId);
      return NextResponse.json({ ok: true, deleted: "account" });
    }
    await deleteAdminBillingSubscription(userId);
    return NextResponse.json({ ok: true, deleted: "subscription" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}