import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { fetchAdminIngestJobStatus } from "@/lib/admin-ingest-server";
import { ADMIN_COOKIE_NAME, verifyAdminSession } from "@/lib/admin-auth";

type RouteContext = { params: Promise<{ jobId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  if (!(await verifyAdminSession(session))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { jobId } = await context.params;
  if (!jobId?.trim()) {
    return NextResponse.json({ error: "Missing job id." }, { status: 400 });
  }

  try {
    const status = await fetchAdminIngestJobStatus(jobId.trim());
    return NextResponse.json(status);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read ingest job.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}