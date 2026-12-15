import { NextResponse } from "next/server";

import {
  parseGatewayCurrency,
  parseGatewayTransactionId,
} from "@/lib/billing/billing-input";
import { fulfillVerifiedPayment } from "@/lib/billing/fulfill-payment";
import { payEurasiaConfigFromEnv } from "@/lib/payeurasia/config";
import { verifyPayEurasiaWebhookSignature } from "@/lib/payeurasia/sign";
import {
  checkoutReferenceFromGatewayReference,
  parseWebhookEvent,
} from "@/lib/payeurasia/webhook-events";

export const dynamic = "force-dynamic";

/** Pro is granted only here — after HMAC verification and amount/reference checks. */
export async function POST(request: Request) {
  const config = payEurasiaConfigFromEnv();
  if (!config) {
    return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-pe-signature");

  if (!verifyPayEurasiaWebhookSignature(rawBody, signature, config.webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const event = parseWebhookEvent(rawBody);
  if (!event?.type) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (event.type !== "payment.succeeded") {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const data = event.data;
  const providerTrxId = parseGatewayTransactionId(data?.id);
  const amountMinor = data?.amount;
  const currency = parseGatewayCurrency(data?.currency);
  const checkoutReference = checkoutReferenceFromGatewayReference(data?.reference);

  if (
    !providerTrxId ||
    typeof amountMinor !== "number" ||
    !Number.isFinite(amountMinor) ||
    amountMinor < 100 ||
    !currency ||
    !checkoutReference
  ) {
    return NextResponse.json({ error: "Incomplete payment event." }, { status: 400 });
  }

  const result = await fulfillVerifiedPayment({
    checkoutReference,
    providerTrxId,
    amountMinor,
    currency,
  });

  if (!result.ok) {
    if (result.reason === "amount_mismatch" || result.reason === "unknown_checkout_reference") {
      return NextResponse.json({ error: result.reason }, { status: 400 });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  return NextResponse.json({ received: true, fulfilled: !result.alreadyFulfilled }, { status: 200 });
}