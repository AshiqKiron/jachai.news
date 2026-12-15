import "server-only";

import { isCheckoutReferenceUuid } from "@/lib/billing/billing-input";

export type PayEurasiaWebhookEvent = {
  id?: string;
  type?: string;
  data?: {
    id?: string;
    amount?: number;
    currency?: string;
    reference?: string;
    status?: string;
  };
};

export function checkoutReferenceFromGatewayReference(reference: string | undefined): string | null {
  if (!reference?.startsWith("kn_")) return null;
  const raw = reference.slice(3).trim();
  if (!isCheckoutReferenceUuid(raw)) return null;
  return raw;
}

export function parseWebhookEvent(rawBody: string): PayEurasiaWebhookEvent | null {
  try {
    return JSON.parse(rawBody) as PayEurasiaWebhookEvent;
  } catch {
    return null;
  }
}