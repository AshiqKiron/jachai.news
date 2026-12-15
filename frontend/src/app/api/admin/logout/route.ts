import { NextResponse } from "next/server";

import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";
import { guardAdminApiMutation } from "@/lib/api-route-guard";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const mutationGuard = await guardAdminApiMutation(request);
  if (mutationGuard) return mutationGuard;
  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
