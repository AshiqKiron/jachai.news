import { NextResponse } from "next/server";

import { timingSafeEqualString } from "@/lib/admin-auth";
import { startAdminIngest } from "@/lib/admin-ingest-server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return timingSafeEqualString(auth, expected);
}

/** Vercel Cron (daily) — triggers RSS ingest against Supabase via the backend API. */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!process.env.INGEST_API_KEY?.trim()) {
    return NextResponse.json({ error: "INGEST_API_KEY is not configured." }, { status: 503 });
  }

  try {
    const started = await startAdminIngest();
    if (started.kind === "queued") {
      return NextResponse.json(
        { ok: true, queued: true, job_id: started.accepted.job_id },
        { status: 202 },
      );
    }
    return NextResponse.json({
      ok: true,
      queued: false,
      articles_created: started.result.articles_created,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed.";
    const conflict = message.toLowerCase().includes("already running");
    return NextResponse.json(
      { ok: false, error: message, skipped: conflict },
      { status: conflict ? 200 : 502 },
    );
  }
}