import "server-only";
import { resolveDataMode } from "@/lib/env";
import { createEmptyDataContext } from "@/lib/repositories/empty-adapter";
import { createSampleDataContext } from "@/lib/repositories/sample-adapter";
import { createSupabaseDataContext } from "@/lib/repositories/supabase-adapter";
import type { DataContext } from "@/lib/repositories/types";

/**
 * Single server-side entry point for reading opportunities, companies,
 * hiring events, and reference metadata.
 *
 * UI components never import fixture arrays directly.
 */
export function getDataContext(): DataContext {
  const mode = resolveDataMode();

  switch (mode) {
    case "sample":
      return createSampleDataContext();
    case "supabase":
      return createSupabaseDataContext();
    case "empty":
    default:
      return createEmptyDataContext();
  }
}
