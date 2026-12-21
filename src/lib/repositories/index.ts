import "server-only";
import { resolveDataMode } from "@/lib/env";
import { createEmptyDataContext } from "@/lib/repositories/empty-adapter";
import { createLivePublicDataContext } from "@/lib/repositories/live-public-adapter";
import { createSupabaseDataContext } from "@/lib/repositories/supabase-adapter";
import type { DataContext } from "@/lib/repositories/types";

/**
 * Single server-side entry point for reading opportunities, companies,
 * hiring events, and reference metadata.
 *
 */
export function getDataContext(): DataContext {
  const mode = resolveDataMode();

  switch (mode) {
    case "live":
      return createLivePublicDataContext();
    case "supabase":
      return createSupabaseDataContext();
    case "empty":
    default:
      return createEmptyDataContext();
  }
}
