import { NextResponse } from "next/server";

import { fetchAdminIngestRuns } from "@/lib/admin-api";
import { requireAdminRouteAuthorized } from "@/lib/admin-route-auth";

export async function GET(request: Request) {
  const unauthorized = await requireAdminRouteAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const runs = await fetchAdminIngestRuns();
    if (!runs) {
      return NextResponse.json({ error: "Could not load ingest history." }, { status: 502 });
    }
    return NextResponse.json(runs, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load ingest history.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
