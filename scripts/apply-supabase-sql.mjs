#!/usr/bin/env node
/**
 * Apply one SQL file to hosted Supabase using DATABASE_POOLER_URL from backend/.env.
 * Usage: node scripts/apply-supabase-sql.mjs supabase/migrations/20251215103000_billing_checkout_reference.sql
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sqlPath = process.argv[2];
if (!sqlPath) {
  console.error("Usage: node scripts/apply-supabase-sql.mjs <path-to.sql>");
  process.exit(1);
}

const abs = resolve(root, sqlPath);
if (!existsSync(abs)) {
  console.error("File not found:", abs);
  process.exit(1);
}

const envPath = join(root, "backend", ".env");
if (!existsSync(envPath)) {
  console.error("Missing backend/.env (run npm run setup:supabase first).");
  process.exit(1);
}

const sql = readFileSync(abs, "utf8");
const runner = `
import asyncio
from pathlib import Path
import os
from dotenv import load_dotenv

async def main():
    import asyncpg
    load_dotenv(${JSON.stringify(envPath)})
    url = os.environ.get("DATABASE_POOLER_URL", "").replace("postgresql://", "postgres://")
    if not url:
        raise SystemExit("DATABASE_POOLER_URL not set")
    conn = await asyncpg.connect(url, statement_cache_size=0)
    try:
        await conn.execute(${JSON.stringify(sql)})
        print("OK:", ${JSON.stringify(sqlPath)})
    finally:
        await conn.close()

asyncio.run(main())
`;

const py = spawnSync("python3", ["-c", runner], { stdio: "inherit", cwd: root });
if (py.status !== 0) {
  console.error(
    "If asyncpg is missing: pip3 install asyncpg python-dotenv",
  );
  process.exit(py.status ?? 1);
}