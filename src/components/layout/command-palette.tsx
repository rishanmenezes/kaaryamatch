"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Building2,
  CalendarDays,
  Compass,
  GraduationCap,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

interface CommandItem {
  id: string;
  group: "Actions" | "Navigate" | "Indian Hubs" | "Tracks";
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const {
    isCommandOpen,
    setCommandOpen,
    savedItems,
    setSavedDrawerOpen,
  } = useCandidateWorkspace();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);

  const go = React.useCallback(
    (href: string) => {
      setCommandOpen(false);
      setQuery("");
      router.push(href);
    },
    [router, setCommandOpen]
  );

  const items = React.useMemo<CommandItem[]>(() => {
    const trimmed = query.trim();
    const list: CommandItem[] = [];

    if (trimmed) {
      list.push({
        id: "search-jobs",
        group: "Actions",
        label: `Search jobs for "${trimmed}"`,
        hint: "Enter",
        icon: Search,
        onSelect: () => go(`/jobs?q=${encodeURIComponent(trimmed)}`),
      });
      list.push({
        id: "search-companies",
        group: "Actions",
        label: `Search companies for "${trimmed}"`,
        icon: Building2,
        onSelect: () => go(`/companies?q=${encodeURIComponent(trimmed)}`),
      });
    }

    list.push({
      id: "open-saved",
      group: "Actions",
      label: "Open saved shortlist",
      hint: `${savedItems.length} saved`,
      icon: Bookmark,
      onSelect: () => {
        setCommandOpen(false);
        setSavedDrawerOpen(true);
      },
    });

    list.push(
      { id: "nav-jobs", group: "Navigate", label: "All Jobs", icon: Briefcase, onSelect: () => go("/jobs") },
      { id: "nav-internships", group: "Navigate", label: "Internships", icon: GraduationCap, onSelect: () => go("/internships") },
      { id: "nav-offcampus", group: "Navigate", label: "Off-Campus Drives", icon: Users, onSelect: () => go("/off-campus") },
      { id: "nav-walkin", group: "Navigate", label: "Walk-In Interviews", icon: CalendarDays, onSelect: () => go("/walk-in-jobs") },
      { id: "nav-companies", group: "Navigate", label: "Companies Directory", icon: Building2, onSelect: () => go("/companies") }
    );

    siteConfig.secondaryQuickLinks.forEach((track) => {
      list.push({
        id: `track-${track.href}`,
        group: "Tracks",
        label: track.label,
        icon: Compass,
        onSelect: () => go(track.href),
      });
    });

    siteConfig.popularLocations.forEach((loc) => {
      list.push({
        id: `loc-${loc.slug}`,
        group: "Indian Hubs",
        label: loc.name,
        hint: loc.state,
        icon: MapPin,
        onSelect: () => go(`/jobs?location=${loc.slug}`),
      });
    });

    if (!trimmed) return list;
    const needle = trimmed.toLowerCase();
    return list.filter(
      (item, idx) =>
        idx < 2 ||
        item.label.toLowerCase().includes(needle) ||
        (item.hint ?? "").toLowerCase().includes(needle) ||
        item.group.toLowerCase().includes(needle)
    );
  }, [go, query, savedItems.length, setCommandOpen, setSavedDrawerOpen]);

  const safeActive = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;
  const activeOptionId = items[safeActive] ? `cmd-opt-${items[safeActive].id}` : null;

  React.useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [activeOptionId]);

  const grouped = React.useMemo(() => {
    const map = new Map<string, Array<{ item: CommandItem; flatIndex: number }>>();
    items.forEach((item, flatIndex) => {
      const bucket = map.get(item.group) ?? [];
      bucket.push({ item, flatIndex });
      map.set(item.group, bucket);
    });
    return Array.from(map.entries());
  }, [items]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        items.length ? (prev - 1 + items.length) % items.length : 0
      );
    } else if (e.key === "Enter" && items[safeActive]) {
      e.preventDefault();
      items[safeActive].onSelect();
    }
  }

  return (
    <Dialog
      open={isCommandOpen}
      onOpenChange={(open) => {
        setCommandOpen(open);
        if (!open) {
          setQuery("");
          setActiveIndex(0);
        }
      }}
    >
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Quick search and navigation</DialogTitle>
        <DialogDescription className="sr-only">
          Type a job title, skill, city, or page name to jump immediately.
        </DialogDescription>

        <div className="flex items-center border-b border-border px-4">
          <Search
            className="h-4 w-4 shrink-0 text-foreground-subtle"
            aria-hidden="true"
          />
          <input
            autoFocus
            role="combobox"
            aria-expanded={isCommandOpen}
            aria-controls="command-palette-listbox"
            aria-activedescendant={
              items[safeActive] ? `cmd-opt-${items[safeActive].id}` : undefined
            }
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search jobs, Indian hubs, tracks, or pages..."
            className="h-13 w-full bg-transparent px-3 pr-10 text-sm text-foreground placeholder:text-foreground-subtle focus:outline-none"
          />
        </div>

        <div id="command-palette-listbox" role="listbox" aria-label="Commands" className="max-h-[380px] overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <p className="py-10 text-center text-xs text-foreground-subtle">
              No matching commands found.
            </p>
          ) : (
            grouped.map(([groupName, entries]) => (
              <div key={groupName} role="group" aria-label={groupName} className="mb-2 last:mb-0">
                <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
                  {groupName}
                </p>
                <div>
                  {entries.map(({ item, flatIndex }) => {
                    const Icon = item.icon;
                    const active = flatIndex === safeActive;
                    return (
                      <button
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={item.onSelect}
                        className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                          active
                            ? "bg-accent-soft text-accent"
                            : "text-foreground-muted hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0 opacity-80" />
                          <span className="truncate font-medium">
                            {item.label}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-foreground-subtle">
                          {item.hint ? <span>{item.hint}</span> : null}
                          <ArrowRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-border bg-surface-muted/60 px-4 py-2 text-[11px] text-foreground-subtle">
          <span>
            <kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
              ↑↓
            </kbd>{" "}
            navigate
          </span>
          <span>
            <kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
              ↵
            </kbd>{" "}
            open
          </span>
          <span>
            <kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
              Esc
            </kbd>{" "}
            close
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
