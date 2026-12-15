import { NextResponse } from "next/server";

import {
  ADMIN_COOKIE_NAME,
  adminSessionToken,
  canIssueLegacyAdminSession,
  verifyLegacyAdminCredentials,
} from "@/lib/admin-auth";
import { rateLimitAdminAuth, rejectCrossOriginMutation } from "@/lib/api-route-guard";
import { normalizeAdminUsername, validateAdminSignInCredentials } from "@/lib/auth-input";

export async function POST(request: Request) {
  const crossOrigin = rejectCrossOriginMutation(request);
  if (crossOrigin) return crossOrigin;
  const rateLimited = await rateLimitAdminAuth(request);
  if (rateLimited) return rateLimited;

  if (!canIssueLegacyAdminSession()) {
    return NextResponse.json(
      {
        error:
          process.env.NODE_ENV === "production"
            ? "Legacy admin sign-in requires ADMIN_PASSWORD and ADMIN_SESSION_SECRET in production."
            : "Admin credentials are not configured on the server.",
      },
      { status: 503 },
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = (await request.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const username = normalizeAdminUsername(typeof body.username === "string" ? body.username : "");
  const password = typeof body.password === "string" ? body.password : "";
  const validation = validateAdminSignInCredentials(username, password);
  if (!validation.ok || !verifyLegacyAdminCredentials(username, password)) {
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, await adminSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
