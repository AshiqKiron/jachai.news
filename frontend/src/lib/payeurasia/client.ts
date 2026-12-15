import "server-only";

import { payEurasiaConfigFromEnv } from "@/lib/payeurasia/config";
import { payEurasiaRequestSignature } from "@/lib/payeurasia/sign";

export type CreatePaymentInput = {
  amountMinor: number;
  currency: "BDT";
  method: string;
  reference: string;
  callbackUrl: string;
};

export type CreatePaymentResult =
  | { ok: true; paymentId: string; status: string; nextAction?: unknown }
  | { ok: false; status: number; detail: string };

export async function createPayEurasiaPayment(
  input: CreatePaymentInput,
): Promise<CreatePaymentResult> {
  const config = payEurasiaConfigFromEnv();
  if (!config) {
    return { ok: false, status: 503, detail: "Payment gateway is not configured." };
  }

  const body = JSON.stringify({
    amount: input.amountMinor,
    currency: input.currency,
    method: input.method,
    reference: input.reference,
    callback_url: input.callbackUrl,
  });

  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = payEurasiaRequestSignature(config.apiSecret, timestamp, body);
  const url = `${config.apiBaseUrl.replace(/\/$/, "")}/payments`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.keyId}`,
        "Content-Type": "application/json",
        "X-PE-Timestamp": timestamp,
        "X-PE-Signature": signature,
      },
      body,
    });
  } catch {
    return { ok: false, status: 502, detail: "Could not reach payment gateway." };
  }

  const text = await response.text();
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      detail: text.slice(0, 240) || "Payment gateway rejected the request.",
    };
  }

  let payload: { id?: string; status?: string; next_action?: unknown };
  try {
    payload = JSON.parse(text) as typeof payload;
  } catch {
    return { ok: false, status: 502, detail: "Invalid payment gateway response." };
  }

  if (!payload.id) {
    return { ok: false, status: 502, detail: "Payment gateway returned no payment id." };
  }

  return {
    ok: true,
    paymentId: payload.id,
    status: payload.status ?? "pending",
    nextAction: payload.next_action,
  };
}