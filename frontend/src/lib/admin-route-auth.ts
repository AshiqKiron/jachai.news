import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { ADMIN_COOKIE_NAME, hasAdminAccess, verifyAdminSession } from "@/lib/admin-auth";
import { guardAdminApiMutation } from "@/lib/api-route-guard";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/** Use on `/api/admin/*` mutating routes (sources, ingest, etc.). */
export async function requireAdminRouteAuthorized(request?: Request): Promise<NextResponse | null> {
  if (request) {
    const mutationGuard = await guardAdminApiMutation(request);
    if (mutationGuard) return mutationGuard;
  }
  if (await isAdminRouteAuthorized()) return null;
  return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
}

export async function isAdminRouteAuthorized(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (await verifyAdminSession(session)) return true;

    const supabase = await createServerSupabaseClient();
    if (!supabase) return false;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    return hasAdminAccess(session, user);
  } catch {
    return false;
  }
}
