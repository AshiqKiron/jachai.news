import { NextResponse } from "next/server";

/** Admin/ingest live on /api/admin/* with server keys — never proxied to FastAPI from the browser. */
export function blockBackendPrivilegedProxy(): NextResponse {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}