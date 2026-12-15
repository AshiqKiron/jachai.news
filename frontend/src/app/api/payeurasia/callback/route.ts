import { NextResponse } from "next/server";

import { billingSiteOrigin } from "@/lib/payeurasia/config";
import { stripInvisibleAndControls } from "@/lib/text-input";

export const dynamic = "force-dynamic";

const ALLOWED_PAYMENT_RETURN_STATUS = new Set([
  "pending",
  "success",
  "succeeded",
  "failed",
  "cancelled",
  "canceled",
]);

/** Browser return URL only — never grants Pro (entitlement stays webhook-only). */
export async function GET(request: Request) {
  const origin = billingSiteOrigin();
  const url = new URL(request.url);
  const rawStatus = stripInvisibleAndControls(url.searchParams.get("status") ?? "pending")
    .trim()
    .toLowerCase()
    .slice(0, 32);
  const status = ALLOWED_PAYMENT_RETURN_STATUS.has(rawStatus) ? rawStatus : "pending";
  const redirect = new URL("/pro", origin);
  redirect.searchParams.set("payment", status);
  return NextResponse.redirect(redirect.toString(), { status: 302 });
}