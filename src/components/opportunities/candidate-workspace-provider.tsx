"use client";

import * as React from "react";
import type { OpportunityCardView } from "@/types/domain";
import { useToast } from "@/components/shared/toast-provider";
import {
  CANDIDATE_PREFS_STORAGE_KEY,
  createEmptyCandidatePreferences,
  hasConfiguredPreferences,
  parseStoredCandidatePreferences,
  type CandidatePreferences,
} from "@/lib/candidate/preferences";
import {
  FOLLOWED_COMPANIES_STORAGE_KEY,
  MAX_RECENTLY_VIEWED,
  MAX_SAVED_SEARCHES,
  parseStoredFollowedCompanies,
  parseStoredRecentlyViewed,
  parseStoredSavedOpportunities,
  parseStoredSavedSearches,
  RECENTLY_VIEWED_STORAGE_KEY,
  SAVED_OPPORTUNITIES_STORAGE_KEY,
  SAVED_SEARCHES_STORAGE_KEY,
  sortSavedByRecent,
  upsertFollowedCompany,
  upsertRecentlyViewed,
  type FollowedCompanyRecord,
  type RecentlyViewedEntry,
  type SavedOpportunitySnapshot,
  type SavedSearchCriteria,
  type SavedSearchRecord,
} from "@/lib/candidate/engagement";

export type {
  FollowedCompanyRecord,
  RecentlyViewedEntry,
  SavedOpportunitySnapshot,
  SavedSearchCriteria,
  SavedSearchRecord,
};

const COMPARE_MAX = 3;

function createLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function toSavedSnapshot(
  item: OpportunityCardView
): SavedOpportunitySnapshot {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    companyId: item.company.id,
    companyName: item.company.name,
    companySlug: item.company.slug,
    companyLogoUrl: item.company.logoUrl,
    employmentType: item.employmentType,
    workMode: item.workMode,
    locationText:
      item.locations.length > 0
        ? item.locations.map((l) => l.city).join(", ")
        : "Not specified",
    experienceBand: item.experienceBand,
    minExperienceYears: item.minExperienceYears,
    maxExperienceYears: item.maxExperienceYears,
    graduationBatches: item.graduationBatches,
    compensation: item.compensation,
    applicationDeadline: item.applicationDeadline,
    lastVerifiedAt: item.lastVerifiedAt,
    sourceCount: item.sourceCount,
    status: item.status,
    savedAt: new Date().toISOString(),
  };
}

interface WorkspaceContextValue {
  hydrated: boolean;
  savedItems: SavedOpportunitySnapshot[];
  savedSearches: SavedSearchRecord[];
  recentlyViewed: RecentlyViewedEntry[];
  followedCompanies: FollowedCompanyRecord[];
  compareItems: SavedOpportunitySnapshot[];
  isSavedDrawerOpen: boolean;
  setSavedDrawerOpen: (open: boolean) => void;
  isCompareOpen: boolean;
  setCompareOpen: (open: boolean) => void;
  isCommandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  candidatePreferences: CandidatePreferences;
  hasPreferences: boolean;
  isPreferencesOpen: boolean;
  setPreferencesOpen: (open: boolean) => void;
  savePreferences: (prefs: CandidatePreferences) => void;
  resetPreferences: () => void;
  deletePreferences: () => void;
  isSaved: (id: string) => boolean;
  isCompared: (id: string) => boolean;
  isFollowingCompany: (idOrSlug: string) => boolean;
  toggleSaved: (snapshot: SavedOpportunitySnapshot) => void;
  removeSaved: (id: string) => void;
  clearSaved: () => void;
  saveSearch: (name: string, criteria: SavedSearchCriteria) => SavedSearchRecord | null;
  updateSearch: (id: string, name: string, criteria: SavedSearchCriteria) => void;
  deleteSearch: (id: string) => void;
  markSearchRun: (id: string) => void;
  recordRecentlyViewed: (entry: Omit<RecentlyViewedEntry, "viewedAt">) => void;
  removeRecentlyViewed: (id: string) => void;
  clearRecentlyViewed: () => void;
  toggleFollowCompany: (record: Omit<FollowedCompanyRecord, "followedAt">) => void;
  unfollowCompany: (id: string) => void;
  toggleCompare: (snapshot: SavedOpportunitySnapshot) => void;
  removeCompare: (id: string) => void;
  clearCompare: () => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

function safeReadStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing write errors gracefully
  }
}

export function CandidateWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { notify } = useToast();
  const [savedItems, setSavedItems] = React.useState<SavedOpportunitySnapshot[]>([]);
  const [savedSearches, setSavedSearches] = React.useState<SavedSearchRecord[]>([]);
  const [recentlyViewed, setRecentlyViewed] = React.useState<RecentlyViewedEntry[]>([]);
  const [followedCompanies, setFollowedCompanies] = React.useState<FollowedCompanyRecord[]>([]);
  const [compareItems, setCompareItems] = React.useState<SavedOpportunitySnapshot[]>([]);
  const [candidatePreferences, setCandidatePreferences] =
    React.useState<CandidatePreferences>(() => createEmptyCandidatePreferences());
  const [hydrated, setHydrated] = React.useState(false);
  const [isSavedDrawerOpen, setSavedDrawerOpen] = React.useState(false);
  const [isCompareOpen, setCompareOpen] = React.useState(false);
  const [isCommandOpen, setCommandOpen] = React.useState(false);
  const [isPreferencesOpen, setPreferencesOpen] = React.useState(false);

  // Hydrate client-only localStorage once after mount without SSR mismatch
  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setSavedItems(
        sortSavedByRecent(
          parseStoredSavedOpportunities(safeReadStorage(SAVED_OPPORTUNITIES_STORAGE_KEY))
        )
      );
      setSavedSearches(
        parseStoredSavedSearches(safeReadStorage(SAVED_SEARCHES_STORAGE_KEY))
      );
      setRecentlyViewed(
        parseStoredRecentlyViewed(safeReadStorage(RECENTLY_VIEWED_STORAGE_KEY))
      );
      setFollowedCompanies(
        parseStoredFollowedCompanies(safeReadStorage(FOLLOWED_COMPANIES_STORAGE_KEY))
      );
      setCandidatePreferences(
        parseStoredCandidatePreferences(safeReadStorage(CANDIDATE_PREFS_STORAGE_KEY))
      );
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    safeWriteStorage(SAVED_OPPORTUNITIES_STORAGE_KEY, savedItems);
  }, [savedItems, hydrated]);

  React.useEffect(() => {
    if (!hydrated) return;
    safeWriteStorage(SAVED_SEARCHES_STORAGE_KEY, savedSearches);
  }, [savedSearches, hydrated]);

  React.useEffect(() => {
    if (!hydrated) return;
    safeWriteStorage(RECENTLY_VIEWED_STORAGE_KEY, recentlyViewed);
  }, [recentlyViewed, hydrated]);

  React.useEffect(() => {
    if (!hydrated) return;
    safeWriteStorage(FOLLOWED_COMPANIES_STORAGE_KEY, followedCompanies);
  }, [followedCompanies, hydrated]);

  // Global Cmd+K / Ctrl+K shortcut for instant navigation & search
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isSaved = React.useCallback(
    (id: string) => savedItems.some((item) => item.id === id),
    [savedItems]
  );

  const isCompared = React.useCallback(
    (id: string) => compareItems.some((item) => item.id === id),
    [compareItems]
  );

  const isFollowingCompany = React.useCallback(
    (idOrSlug: string) =>
      followedCompanies.some((c) => c.id === idOrSlug || c.slug === idOrSlug),
    [followedCompanies]
  );

  const toggleSaved = React.useCallback(
    (snapshot: SavedOpportunitySnapshot) => {
      if (savedItems.some((item) => item.id === snapshot.id)) {
        notify("Removed from saved jobs");
        setSavedItems((previous) =>
          previous.filter((item) => item.id !== snapshot.id)
        );
        return;
      }

      notify("Saved locally on this device", "accent");
      const stamped = { ...snapshot, savedAt: new Date().toISOString() };
      setSavedItems((previous) =>
        sortSavedByRecent([
          stamped,
          ...previous.filter((item) => item.id !== snapshot.id),
        ])
      );
    },
    [notify, savedItems]
  );

  const removeSaved = React.useCallback(
    (id: string) => {
      setSavedItems((prev) => prev.filter((i) => i.id !== id));
      notify("Removed from saved jobs");
    },
    [notify]
  );

  const clearSaved = React.useCallback(() => {
    setSavedItems([]);
    notify("Cleared saved shortlist");
  }, [notify]);

  const saveSearch = React.useCallback(
    (name: string, criteria: SavedSearchCriteria): SavedSearchRecord | null => {
      const cleanedName = name.trim().slice(0, 100);
      if (!cleanedName) return null;
      const nowIso = new Date().toISOString();
      const record: SavedSearchRecord = {
        id: createLocalId("srch"),
        name: cleanedName,
        criteria,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastRunAt: nowIso,
      };
      if (savedSearches.length >= MAX_SAVED_SEARCHES) {
        notify(`Limit reached (${MAX_SAVED_SEARCHES} saved searches)`);
        return null;
      }
      notify(`Saved search "${cleanedName}" locally`, "accent");
      setSavedSearches((previous) => [record, ...previous]);
      return record;
    },
    [notify, savedSearches.length]
  );

  const updateSearch = React.useCallback(
    (id: string, name: string, criteria: SavedSearchCriteria) => {
      const cleanedName = name.trim().slice(0, 100);
      if (!cleanedName) return;
      const nowIso = new Date().toISOString();
      setSavedSearches((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, name: cleanedName, criteria, updatedAt: nowIso } : s
        )
      );
      notify("Updated saved search");
    },
    [notify]
  );

  const deleteSearch = React.useCallback(
    (id: string) => {
      setSavedSearches((prev) => prev.filter((s) => s.id !== id));
      notify("Deleted saved search");
    },
    [notify]
  );

  const markSearchRun = React.useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setSavedSearches((prev) =>
      prev.map((s) => (s.id === id ? { ...s, lastRunAt: nowIso } : s))
    );
  }, []);

  const recordRecentlyViewed = React.useCallback(
    (entry: Omit<RecentlyViewedEntry, "viewedAt">) => {
      setRecentlyViewed((prev) =>
        upsertRecentlyViewed(
          prev,
          { ...entry, viewedAt: new Date().toISOString() },
          MAX_RECENTLY_VIEWED
        )
      );
    },
    []
  );

  const removeRecentlyViewed = React.useCallback(
    (id: string) => {
      setRecentlyViewed((prev) => prev.filter((item) => item.id !== id));
      notify("Removed from recently viewed");
    },
    [notify]
  );

  const clearRecentlyViewed = React.useCallback(() => {
    setRecentlyViewed([]);
    notify("Cleared viewing history");
  }, [notify]);

  const toggleFollowCompany = React.useCallback(
    (record: Omit<FollowedCompanyRecord, "followedAt">) => {
      const exists = followedCompanies.some(
        (company) => company.id === record.id || company.slug === record.slug
      );
      if (exists) {
        notify(`Unfollowed ${record.name}`);
        setFollowedCompanies((previous) =>
          previous.filter(
            (company) =>
              company.id !== record.id && company.slug !== record.slug
          )
        );
        return;
      }

      notify(`Following ${record.name} locally`, "accent");
      setFollowedCompanies((previous) =>
        upsertFollowedCompany(previous, {
          ...record,
          followedAt: new Date().toISOString(),
        })
      );
    },
    [followedCompanies, notify]
  );

  const unfollowCompany = React.useCallback(
    (id: string) => {
      const target = followedCompanies.find((company) => company.id === id);
      if (target) notify(`Unfollowed ${target.name}`);
      setFollowedCompanies((previous) =>
        previous.filter((company) => company.id !== id)
      );
    },
    [followedCompanies, notify]
  );

  const toggleCompare = React.useCallback(
    (snapshot: SavedOpportunitySnapshot) => {
      if (compareItems.some((item) => item.id === snapshot.id)) {
        notify("Removed from comparison");
        setCompareItems((previous) =>
          previous.filter((item) => item.id !== snapshot.id)
        );
        return;
      }
      if (compareItems.length >= COMPARE_MAX) {
        notify(`You can compare up to ${COMPARE_MAX} roles at once`);
        return;
      }

      notify(`Added to compare (${compareItems.length + 1}/${COMPARE_MAX})`, "accent");
      setCompareItems((previous) => [
        ...previous.filter((item) => item.id !== snapshot.id),
        snapshot,
      ]);
    },
    [compareItems, notify]
  );

  const removeCompare = React.useCallback((id: string) => {
    setCompareItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const clearCompare = React.useCallback(() => {
    setCompareItems([]);
    setCompareOpen(false);
  }, []);

  const savePreferences = React.useCallback(
    (prefs: CandidatePreferences) => {
      const stamped: CandidatePreferences = {
        ...prefs,
        updatedAt: new Date().toISOString(),
      };
      setCandidatePreferences(stamped);
      safeWriteStorage(CANDIDATE_PREFS_STORAGE_KEY, stamped);
      notify("Preferences saved locally in this browser", "accent");
    },
    [notify]
  );

  const resetPreferences = React.useCallback(() => {
    const empty = createEmptyCandidatePreferences();
    setCandidatePreferences(empty);
    try {
      window.localStorage.removeItem(CANDIDATE_PREFS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    notify("Preferences reset");
  }, [notify]);

  const deletePreferences = React.useCallback(() => {
    const empty = createEmptyCandidatePreferences();
    setCandidatePreferences(empty);
    try {
      window.localStorage.removeItem(CANDIDATE_PREFS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    notify("Locally stored preferences deleted from this browser");
  }, [notify]);

  const hasPreferences = React.useMemo(
    () => hasConfiguredPreferences(candidatePreferences),
    [candidatePreferences]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        hydrated,
        savedItems,
        savedSearches,
        recentlyViewed,
        followedCompanies,
        compareItems,
        isSavedDrawerOpen,
        setSavedDrawerOpen,
        isCompareOpen,
        setCompareOpen,
        isCommandOpen,
        setCommandOpen,
        candidatePreferences,
        hasPreferences,
        isPreferencesOpen,
        setPreferencesOpen,
        savePreferences,
        resetPreferences,
        deletePreferences,
        isSaved,
        isCompared,
        isFollowingCompany,
        toggleSaved,
        removeSaved,
        clearSaved,
        saveSearch,
        updateSearch,
        deleteSearch,
        markSearchRun,
        recordRecentlyViewed,
        removeRecentlyViewed,
        clearRecentlyViewed,
        toggleFollowCompany,
        unfollowCompany,
        toggleCompare,
        removeCompare,
        clearCompare,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useCandidateWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useCandidateWorkspace must be used inside CandidateWorkspaceProvider"
    );
  }
  return ctx;
}
