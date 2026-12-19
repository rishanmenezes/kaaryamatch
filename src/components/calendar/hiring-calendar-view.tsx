"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  List,
  MapPin,
} from "lucide-react";
import type { HiringEventType, HiringEventView } from "@/types/domain";
import {
  formatDateTimeIST,
  formatDayMonthIST,
  formatMonthYearIST,
  hiringEventTypeLabels,
} from "@/lib/formatters";
import { useToast } from "@/components/shared/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SampleBadge } from "@/components/shared/sample-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

interface HiringCalendarViewProps {
  events: HiringEventView[];
  isSampleMode: boolean;
}

const EVENT_TYPE_FILTERS: Array<{ value: "all" | HiringEventType; label: string }> = [
  { value: "all", label: "All events" },
  { value: "walk_in", label: "Walk-in interviews" },
  { value: "off_campus_drive", label: "Off-campus drives" },
  { value: "campus_drive", label: "Campus recruitment" },
  { value: "application_deadline", label: "Deadlines" },
  { value: "exam_date", label: "Exams & notices" },
  { value: "info_session", label: "Info sessions" },
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function toIstDateKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
  return parts; // YYYY-MM-DD
}

function toIcsTimestamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function downloadEventIcs(view: HiringEventView) {
  const start = toIcsTimestamp(view.event.startsAt);
  const end = view.event.endsAt
    ? toIcsTimestamp(view.event.endsAt)
    : toIcsTimestamp(new Date(new Date(view.event.startsAt).getTime() + 60 * 60 * 1000).toISOString());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//KaaryaMatch//Hiring Calendar//EN",
    "BEGIN:VEVENT",
    `UID:${view.event.id}@kaaryamatch.netlify.app`,
    `DTSTAMP:${toIcsTimestamp(new Date().toISOString())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(`${view.event.title} (${view.company.name})`)}`,
    `LOCATION:${escapeIcsText(
      [view.location?.city, view.event.venueDetails].filter(Boolean).join(" — ") || "India"
    )}`,
    `DESCRIPTION:${escapeIcsText(view.event.notes ?? hiringEventTypeLabels[view.event.eventType])}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const blob = new Blob([lines.join("\r\n")], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${view.event.slug}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function HiringCalendarView({
  events,
  isSampleMode,
}: HiringCalendarViewProps) {
  const { notify } = useToast();
  const [selectedType, setSelectedType] = React.useState<"all" | HiringEventType>("all");
  const [layout, setLayout] = React.useState<"agenda" | "month">("agenda");
  const [selectedDayKey, setSelectedDayKey] = React.useState<string | null>(null);

  const firstEventDate = React.useMemo(() => {
    const first = events[0]?.event.startsAt;
    if (!first) return { year: 2026, month: 11 }; // Dec 2026 fallback when empty
    const key = toIstDateKey(first);
    const [y, m] = key.split("-").map((v) => Number.parseInt(v, 10));
    return { year: y || 2026, month: (m || 12) - 1 };
  }, [events]);

  const [cursor, setCursor] = React.useState(firstEventDate);

  const filtered = React.useMemo(() => {
    if (selectedType === "all") return events;
    return events.filter((item) => item.event.eventType === selectedType);
  }, [events, selectedType]);

  const groupedByMonth = React.useMemo(() => {
    const groups = new Map<string, HiringEventView[]>();
    for (const item of filtered) {
      const label = formatMonthYearIST(item.event.startsAt);
      const list = groups.get(label) ?? [];
      list.push(item);
      groups.set(label, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const eventsByDay = React.useMemo(() => {
    const map = new Map<string, HiringEventView[]>();
    for (const item of filtered) {
      const key = toIstDateKey(item.event.startsAt);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [filtered]);

  const monthCells = React.useMemo(() => {
    const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
    // Shift Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null; key: string | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ day: null, key: null });
    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(cursor.month + 1).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      cells.push({ day, key: `${cursor.year}-${mm}-${dd}` });
    }
    return cells;
  }, [cursor]);

  const activeMonthTitle = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(cursor.year, cursor.month, 1)));

  function shiftMonth(delta: number) {
    setSelectedDayKey(null);
    setCursor((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  }

  function handleExport(view: HiringEventView) {
    downloadEventIcs(view);
    notify("Downloaded .ics calendar file", "accent");
  }

  const dayDrawerEvents = selectedDayKey ? eventsByDay.get(selectedDayKey) ?? [] : [];

  return (
    <div>
      {/* Controls Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter hiring events by type"
          className="no-scrollbar flex flex-wrap gap-1.5"
        >
          {EVENT_TYPE_FILTERS.map((filter) => {
            const active = selectedType === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedType(filter.value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                )}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Calendar display mode"
          className="inline-flex self-start rounded-lg border border-border-strong bg-surface p-0.5 lg:self-auto"
        >
          <button
            type="button"
            aria-pressed={layout === "agenda"}
            onClick={() => setLayout("agenda")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              layout === "agenda"
                ? "bg-muted text-foreground"
                : "text-foreground-muted hover:text-foreground"
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Agenda</span>
          </button>
          <button
            type="button"
            aria-pressed={layout === "month"}
            onClick={() => setLayout("month")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              layout === "month"
                ? "bg-muted text-foreground"
                : "text-foreground-muted hover:text-foreground"
            )}
          >
            <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Month grid</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
            title={
              !isSampleMode && events.length === 0
                ? "No upcoming hiring events published yet"
                : "No events match this category"
            }
            description={
              !isSampleMode && events.length === 0
                ? "Verified walk-in interview dates, off-campus deadlines, campus nominations, and public-sector exam milestones will appear here chronologically in IST."
                : "Select another event type above to view all scheduled items."
            }
            actionLabel={events.length > 0 ? "Show all events" : "Browse jobs"}
            actionHref={events.length > 0 ? "/hiring-calendar" : "/jobs"}
          />
        </div>
      ) : layout === "month" ? (
        <div className="mt-8 space-y-5">
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">
                {activeMonthTitle}
              </h2>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                  className="h-8 w-8"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                  className="h-8 w-8"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 border-b border-border bg-surface-muted/60 text-center text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-border">
              {monthCells.map((cell, idx) => {
                const dayEvents = cell.key ? eventsByDay.get(cell.key) ?? [] : [];
                const active = cell.key !== null && cell.key === selectedDayKey;
                return (
                  <button
                    key={cell.key ?? `blank-${idx}`}
                    type="button"
                    disabled={!cell.key || dayEvents.length === 0}
                    onClick={() => cell.key && setSelectedDayKey(cell.key)}
                    className={cn(
                      "flex min-h-[82px] flex-col items-start p-2 text-left transition-colors sm:min-h-[96px]",
                      !cell.key && "bg-surface-muted/30",
                      dayEvents.length > 0 && "hover:bg-accent-soft/40 cursor-pointer",
                      active && "bg-accent-soft ring-2 ring-inset ring-accent"
                    )}
                  >
                    {cell.day ? (
                      <span
                        className={cn(
                          "text-xs font-medium tabular-nums",
                          dayEvents.length > 0
                            ? "font-semibold text-foreground"
                            : "text-foreground-subtle"
                        )}
                      >
                        {cell.day}
                      </span>
                    ) : null}

                    {dayEvents.length > 0 ? (
                      <div className="mt-1.5 w-full space-y-1">
                        {dayEvents.slice(0, 2).map((view) => (
                          <div
                            key={view.event.id}
                            className="truncate rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent"
                          >
                            {view.company.name}
                          </div>
                        ))}
                        {dayEvents.length > 2 ? (
                          <span className="block px-1 text-[10px] tabular-nums text-foreground-subtle">
                            +{dayEvents.length - 2} more
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDayKey && dayDrawerEvents.length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold tabular-nums text-foreground">
                Events on {selectedDayKey} (IST)
              </h3>
              {dayDrawerEvents.map((view) => (
                <article
                  key={view.event.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">
                        {hiringEventTypeLabels[view.event.eventType]}
                      </Badge>
                      {view.event.isSample ? <SampleBadge label="Sample" /> : null}
                    </div>
                    <h4 className="mt-1.5 text-sm font-semibold text-foreground">
                      {view.event.title}
                    </h4>
                    <p className="mt-0.5 text-xs text-foreground-muted">
                      {view.company.name} · {view.location?.city ?? "TBD"} ·{" "}
                      {formatDateTimeIST(view.event.startsAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleExport(view)}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>.ics</span>
                    </Button>
                    {view.opportunity ? (
                      <Button asChild size="sm">
                        <Link href={`/jobs/${view.opportunity.slug}`}>
                          View role
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-center text-xs text-foreground-subtle">
              Select any highlighted date to inspect its scheduled events and
              download a calendar invite.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {groupedByMonth.map(([monthLabel, monthEvents]) => (
            <section key={monthLabel} aria-label={monthLabel}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
                  {monthLabel}
                </h2>
                <span className="h-px flex-1 bg-border" aria-hidden="true" />
                <span className="text-xs tabular-nums text-foreground-subtle">
                  {monthEvents.length} item{monthEvents.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="space-y-3">
                {monthEvents.map((view) => {
                  const { event, company, location, opportunity } = view;
                  return (
                    <article
                      key={event.id}
                      className="card-interactive flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-start"
                    >
                      <div className="flex shrink-0 flex-row items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-center sm:w-24 sm:flex-col sm:gap-0.5">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {formatDayMonthIST(event.startsAt)}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-foreground-subtle">
                          IST
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              event.eventType === "application_deadline"
                                ? "warning"
                                : event.eventType === "walk_in"
                                  ? "accent"
                                  : "outline"
                            }
                          >
                            {hiringEventTypeLabels[event.eventType]}
                          </Badge>
                          {event.isSample ? <SampleBadge label="Sample" /> : null}
                        </div>

                        <h3 className="mt-2 text-base font-semibold tracking-[-0.015em] text-foreground">
                          {event.title}
                        </h3>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-muted">
                          <Link
                            href={`/companies/${company.slug}`}
                            className="font-medium text-foreground-muted hover:text-accent hover:underline"
                          >
                            {company.name}
                          </Link>
                          <span className="inline-flex items-center gap-1">
                            <MapPin
                              className="h-3.5 w-3.5 text-foreground-subtle"
                              aria-hidden="true"
                            />
                            <span>{location?.city ?? "Location TBD"}</span>
                          </span>
                          <span className="tabular-nums text-foreground-subtle">
                            {formatDateTimeIST(event.startsAt)}
                          </span>
                        </div>

                        {event.venueDetails ? (
                          <p className="mt-2 text-xs text-foreground-muted">
                            Venue / Mode: {event.venueDetails}
                          </p>
                        ) : null}
                        {event.notes ? (
                          <p className="mt-1 text-xs text-foreground-subtle">
                            {event.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleExport(view)}
                          title="Add to calendar (.ics download)"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>.ics</span>
                        </Button>

                        {opportunity ? (
                          <Button asChild size="sm" variant="secondary">
                            <Link href={`/jobs/${opportunity.slug}`}>
                              <span>View role</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
