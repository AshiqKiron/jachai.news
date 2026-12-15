import { NextResponse } from "next/server";

import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";
import { normalizeEmail, normalizedDisplayName, validateSignUpFields } from "@/lib/auth-input";
import { createAdminUser, listAdminUsers } from "@/lib/admin-users";
import type { AdminUserPlan } from "@/lib/admin-user-types";
import type { SubscriptionPlan } from "@/lib/database.types";

const SUBSCRIPTION_PLANS = new Set<SubscriptionPlan>(["day", "monthly", "yearly"]);

export async function GET() {
  const unauthorized = await requireAdminRouteAuthorized();
  if (unauthorized) return unauthorized;

  const payload = await listAdminUsers();
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  let body: {
    email?: string;
    password?: string;
    displayName?: string;
    plan?: AdminUserPlan;
    subscriptionPlan?: SubscriptionPlan;
    grantAdmin?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";
  const displayName = body.displayName?.length ? normalizedDisplayName(body.displayName) : "";
  const validation = validateSignUpFields(email, password, displayName);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.message }, { status: 400 });
  }

  const plan: AdminUserPlan = body.plan === "pro" ? "pro" : "free";
  const subscriptionPlan =
    body.subscriptionPlan && SUBSCRIPTION_PLANS.has(body.subscriptionPlan)
      ? body.subscriptionPlan
      : undefined;
  const grantAdmin = body.grantAdmin === true;

  try {
    const user = await createAdminUser({
      email,
      password,
      displayName: displayName || undefined,
      plan,
      subscriptionPlan,
      grantAdmin,
    });
    return NextResponse.json(user, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create user.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
