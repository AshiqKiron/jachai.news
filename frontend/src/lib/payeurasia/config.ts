import "server-only";

export type PayEurasiaConfig = {
  apiBaseUrl: string;
  keyId: string;
  apiSecret: string;
  webhookSecret: string;
  callbackUrl: string;
};

export function payEurasiaConfigFromEnv(): PayEurasiaConfig | null {
  const apiBaseUrl = process.env.PAYEURASIA_API_BASE_URL?.trim();
  const keyId = process.env.PAYEURASIA_KEY_ID?.trim();
  const apiSecret = process.env.PAYEURASIA_API_SECRET?.trim();
  const webhookSecret = process.env.PAYEURASIA_WEBHOOK_SECRET?.trim();
  const callbackUrl = process.env.PAYEURASIA_CALLBACK_URL?.trim();
  if (!apiBaseUrl || !keyId || !apiSecret || !webhookSecret || !callbackUrl) {
    return null;
  }
  return { apiBaseUrl, keyId, apiSecret, webhookSecret, callbackUrl };
}

/** Public site origin for redirects after payment (no secrets). */
export function billingSiteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;
  return "http://localhost:3000";
}