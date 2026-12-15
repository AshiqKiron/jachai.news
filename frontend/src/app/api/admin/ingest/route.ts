import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { ADMIN_COOKIE_NAME, verifyAdminSession } from "@/lib/admin-auth";
import { guardAdminApiMutation } from "@/lib/api-route-guard";
import { startAdminIngest } from "@/lib/admin-ingest-server";

export async function POST(request: Request) {
  const mutationGuard = await guardAdminApiMutation(request);
  if (mutationGuard) return mutationGuard;

  const session = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  if (!(await verifyAdminSession(session))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const started = await startAdminIngest();
    if (started.kind === "queued") {
      return NextResponse.json(started.accepted, { status: 202 });
    }
    return NextResponse.json(started.result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
