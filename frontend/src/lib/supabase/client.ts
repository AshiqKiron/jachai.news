import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "../database.types";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "./config";

/** SSR browser client — cast so table inserts match `createClient<Database>` (SSR typings omit row inserts). */
export function createBrowserSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured()) return null;
  return createBrowserClient<Database>(
    getSupabaseUrl(),
    getSupabaseAnonKey(),
  ) as unknown as SupabaseClient<Database>;
}
