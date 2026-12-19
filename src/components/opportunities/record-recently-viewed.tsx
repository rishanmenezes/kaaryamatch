"use client";

import * as React from "react";
import {
  useCandidateWorkspace,
  type RecentlyViewedEntry,
} from "@/components/opportunities/candidate-workspace-provider";

/**
 * Records a lightweight local-only viewing history entry in browser localStorage
 * when a visitor opens a job detail page. Never logs resumes or preferences.
 */
export function RecordRecentlyViewed({
  entry,
}: {
  entry: Omit<RecentlyViewedEntry, "viewedAt">;
}) {
  const { hydrated, recordRecentlyViewed } = useCandidateWorkspace();
  const recordedIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!hydrated) return;
    if (recordedIdRef.current === entry.id) return;
    recordedIdRef.current = entry.id;
    recordRecentlyViewed(entry);
  }, [hydrated, entry, recordRecentlyViewed]);

  return null;
}
