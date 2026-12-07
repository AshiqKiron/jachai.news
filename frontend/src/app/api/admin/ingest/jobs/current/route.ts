import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { fetchActiveAdminIngestJob } from "@/lib/admin-ingest-server";
import { ADMIN_COOKIE_NAME, verifyAdminSession } from "@/lib/admin-auth";

export async function GET() {
  const session = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  if (!(await verifyAdminSession(session))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const status = await fetchActiveAdminIngestJob();
    if (!status) return new NextResponse(null, { status: 204 });
    return NextResponse.json(status);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read ingest job.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
