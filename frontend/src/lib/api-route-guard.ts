import "server-only";

import { NextResponse } from "next/server";

import { consumeDistributedRateLimit } from "@/lib/redis-rate-limit";

export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/** Block cross-site POST/PATCH/DELETE to sensitive Next route handlers. */
export function rejectCrossOriginMutation(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  if (process.env.NODE_ENV !== "production") {
    return null;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const requestOrigin = new URL(request.url).origin;
      if (new URL(origin).origin === requestOrigin) {
        return null;
      }
    } catch {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  return null;
}

const ADMIN_AUTH_LIMIT = { windowMs: 15 * 60 * 1000, max: 15 };
const ADMIN_MUTATION_LIMIT = { windowMs: 60 * 60 * 1000, max: 120 };

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Try again later." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

export async function rateLimitAdminAuth(request: Request): Promise<NextResponse | null> {
  const ip = clientIpFromRequest(request);
  const allowed = await consumeDistributedRateLimit(`admin-auth:${ip}`, ADMIN_AUTH_LIMIT);
  if (allowed) return null;
  return rateLimitResponse(900);
}

export async function rateLimitAdminMutation(request: Request): Promise<NextResponse | null> {
  const ip = clientIpFromRequest(request);
  const allowed = await consumeDistributedRateLimit(`admin-mutation:${ip}`, ADMIN_MUTATION_LIMIT);
  if (allowed) return null;
  return rateLimitResponse(3600);
}

/** Cross-origin check + Redis-backed mutation throttle for `/api/admin/*` writes. */
export async function guardAdminApiMutation(request: Request): Promise<NextResponse | null> {
  const crossOrigin = rejectCrossOriginMutation(request);
  if (crossOrigin) return crossOrigin;
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }
  return rateLimitAdminMutation(request);
}