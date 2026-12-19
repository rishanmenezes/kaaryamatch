"use client";

import * as React from "react";
import { ChevronDown, X } from "lucide-react";
import type {
  Category,
  EmploymentType,
  JobSource,
  Location,
} from "@/types/domain";
import {
  BRANCH_FILTER_OPTIONS,
  COMPENSATION_BANDS,
  compensationBandLabels,
  EDUCATION_FILTER_OPTIONS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_FILTER_OPTIONS,
  experienceFilterLabels,
  GRADUATION_BATCH_OPTIONS,
  POSTED_WITHIN_OPTIONS,
  postedWithinLabels,
  WORK_MODES,
  type OpportunityQuery,
  type PostedWithinOption,
} from "@/lib/filters";
import { employmentTypeLabels, workModeLabels } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface JobFiltersProps {
  query: OpportunityQuery;
  locations: Location[];
  sources: JobSource[];
  categories: Category[];
  lockedEmploymentTypes?: EmploymentType[];
  onUpdate: (patch: Partial<OpportunityQuery>) => void;
  onReset: () => void;
  idPrefix?: string;
  hideHeading?: boolean;
}

function toggleArrayValue<T>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((entry) => entry !== value)
    : [...list, value];
}

function CollapsibleFilterGroup({
  title,
  count = 0,
  defaultOpen = true,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen || count > 0}
      className="group border-t border-border pt-3.5 first:border-t-0 first:pt-0"
    >
      <summary className="flex list-none items-center justify-between gap-2 pb-2.5 text-xs font-semibold uppercase tracking-wider text-foreground cursor-pointer select-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <span>{title}</span>
          {count > 0 ? (
            <Badge variant="accent" className="px-1.5 py-0 text-[10px] tabular-nums">
              {count}
            </Badge>
          ) : null}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-foreground-subtle transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="pt-0.5 pb-1">{children}</div>
    </details>
  );
}

export function JobFilters({
  query,
  locations,
  sources,
  categories,
  lockedEmploymentTypes,
  onUpdate,
  onReset,
  idPrefix = "filter",
  hideHeading = false,
}: JobFiltersProps) {
  const hasLockedType = Boolean(
    lockedEmploymentTypes && lockedEmploymentTypes.length > 0
  );

  const minInputRef = React.useRef<HTMLInputElement>(null);
  const maxInputRef = React.useRef<HTMLInputElement>(null);

  const stateOptions = React.useMemo(() => {
    const unique = Array.from(new Set(locations.map((l) => l.state))).sort(
      (a, b) => (a === "Pan-India" ? -1 : b === "Pan-India" ? 1 : a.localeCompare(b))
    );
    return unique;
  }, [locations]);

  const visibleCities = React.useMemo(() => {
    if (query.states.length === 0) return locations;
    const selectedSet = new Set(query.states.map((s) => s.toLowerCase()));
    return locations.filter(
      (loc) =>
        selectedSet.has(loc.state.toLowerCase()) ||
        (loc.isRemoteProxy && selectedSet.has("pan-india"))
    );
  }, [locations, query.states]);

  function handleApplyCtcRange(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const minRaw = minInputRef.current?.value.trim() ?? "";
    const maxRaw = maxInputRef.current?.value.trim() ?? "";
    const parsedMin = minRaw ? Number(minRaw) : null;
    const parsedMax = maxRaw ? Number(maxRaw) : null;
    onUpdate({
      ctcMinLpa:
        parsedMin !== null && Number.isFinite(parsedMin) && parsedMin >= 0
          ? parsedMin
          : null,
      ctcMaxLpa:
        parsedMax !== null && Number.isFinite(parsedMax) && parsedMax >= 0
          ? parsedMax
          : null,
      page: 1,
    });
  }

  const educationGroupCount =
    query.education.length +
    query.branches.length +
    (query.hasAcademicCriteria ? 1 : 0);

  const compGroupCount =
    (query.compensation !== "any" ? 1 : 0) +
    (query.ctcMinLpa !== null || query.ctcMaxLpa !== null ? 1 : 0);

  return (
    <div className="space-y-4">
      <div
        className={`flex items-center ${hideHeading ? "justify-end" : "justify-between"}`}
      >
        {!hideHeading ? (
          <h2 className="text-sm font-semibold text-foreground">Filters</h2>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="h-8 px-2 text-xs text-accent hover:text-accent-hover sm:h-7"
        >
          Clear all
        </Button>
      </div>

      {/* Date Posted / Discovered */}
      <CollapsibleFilterGroup
        title="Date Added"
        count={query.postedWithin ? 1 : 0}
        defaultOpen
      >
        <select
          aria-label="Filter by date posted or discovered"
          value={query.postedWithin}
          onChange={(e) =>
            onUpdate({
              postedWithin: e.target.value as PostedWithinOption,
              page: 1,
            })
          }
          className="h-10 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 cursor-pointer sm:h-9"
        >
          {POSTED_WITHIN_OPTIONS.map((opt) => (
            <option key={opt || "any"} value={opt}>
              {opt === "" ? "Any time" : postedWithinLabels[opt]}
            </option>
          ))}
        </select>
      </CollapsibleFilterGroup>

      {/* Work Mode */}
      <CollapsibleFilterGroup title="Work Mode" count={query.workModes.length}>
        <div className="space-y-2">
          {WORK_MODES.map((mode) => {
            const id = `${idPrefix}-wm-${mode}`;
            return (
              <div key={mode} className="flex items-center gap-2.5">
                <Checkbox
                  id={id}
                  checked={query.workModes.includes(mode)}
                  onCheckedChange={() =>
                    onUpdate({
                      workModes: toggleArrayValue(query.workModes, mode),
                      page: 1,
                    })
                  }
                />
                <Label
                  htmlFor={id}
                  className="flex-1 py-1 text-sm font-normal text-foreground-muted cursor-pointer sm:py-0"
                >
                  {mode === "remote" ? "Remote (India)" : workModeLabels[mode]}
                </Label>
              </div>
            );
          })}
        </div>
      </CollapsibleFilterGroup>

      {/* Experience */}
      <CollapsibleFilterGroup
        title="Experience"
        count={query.experience ? 1 : 0}
      >
        <select
          aria-label="Filter by experience level"
          value={query.experience}
          onChange={(e) =>
            onUpdate({
              experience: e.target.value as OpportunityQuery["experience"],
              page: 1,
            })
          }
          className="h-10 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 cursor-pointer sm:h-9"
        >
          <option value="">All experience levels</option>
          {EXPERIENCE_FILTER_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {experienceFilterLabels[opt]}
            </option>
          ))}
        </select>
      </CollapsibleFilterGroup>

      {/* Employment / Opportunity Type */}
      {!hasLockedType ? (
        <CollapsibleFilterGroup
          title="Employment Type"
          count={query.employmentTypes.length}
        >
          <div className="space-y-2">
            {EMPLOYMENT_TYPES.map((type) => {
              const id = `${idPrefix}-et-${type}`;
              return (
                <div key={type} className="flex items-center gap-2.5">
                  <Checkbox
                    id={id}
                    checked={query.employmentTypes.includes(type)}
                    onCheckedChange={() =>
                      onUpdate({
                        employmentTypes: toggleArrayValue(
                          query.employmentTypes,
                          type
                        ),
                        page: 1,
                      })
                    }
                  />
                  <Label
                    htmlFor={id}
                    className="flex-1 py-1 text-sm font-normal text-foreground-muted cursor-pointer sm:py-0"
                  >
                    {employmentTypeLabels[type]}
                  </Label>
                </div>
              );
            })}
          </div>
        </CollapsibleFilterGroup>
      ) : null}

      {/* Compensation + Custom CTC Range */}
      <CollapsibleFilterGroup title="Compensation" count={compGroupCount}>
        <div className="space-y-3">
          <select
            aria-label="Filter by compensation"
            value={query.compensation}
            onChange={(e) =>
              onUpdate({
                compensation: e.target.value as OpportunityQuery["compensation"],
                page: 1,
              })
            }
            className="h-10 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 cursor-pointer sm:h-9"
          >
            {COMPENSATION_BANDS.map((band) => (
              <option key={band} value={band}>
                {compensationBandLabels[band]}
              </option>
            ))}
          </select>

          <form
            onSubmit={handleApplyCtcRange}
            key={`${query.ctcMinLpa ?? ""}-${query.ctcMaxLpa ?? ""}`}
            className="space-y-2 border-t border-border/70 pt-2.5"
          >
            <p className="text-[11px] font-medium text-foreground-subtle">
              Annual equivalent CTC (₹ LPA)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Input
                ref={minInputRef}
                type="number"
                inputMode="decimal"
                min={0}
                max={500}
                step="0.5"
                defaultValue={query.ctcMinLpa ?? ""}
                placeholder="Min"
                aria-label="Minimum CTC in LPA"
                className="h-8 text-xs tabular-nums"
              />
              <Input
                ref={maxInputRef}
                type="number"
                inputMode="decimal"
                min={0}
                max={500}
                step="0.5"
                defaultValue={query.ctcMaxLpa ?? ""}
                placeholder="Max"
                aria-label="Maximum CTC in LPA"
                className="h-8 text-xs tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="outline" size="sm" className="h-8 flex-1 text-xs sm:h-7">
                Apply range
              </Button>
              {query.ctcMinLpa !== null || query.ctcMaxLpa !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-foreground-subtle sm:h-7"
                  onClick={() =>
                    onUpdate({ ctcMinLpa: null, ctcMaxLpa: null, page: 1 })
                  }
                >
                  Clear
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      </CollapsibleFilterGroup>

      {/* Category */}
      {categories.length > 0 ? (
        <CollapsibleFilterGroup
          title="Category"
          count={query.category ? 1 : 0}
          defaultOpen={false}
        >
          <select
            aria-label="Filter by category"
            value={query.category}
            onChange={(e) => onUpdate({ category: e.target.value, page: 1 })}
            className="h-10 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 cursor-pointer sm:h-9"
          >
            <option value="">All industries & functions</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </CollapsibleFilterGroup>
      ) : null}

      {/* Location: State + City + Remote India */}
      <CollapsibleFilterGroup
        title="State & City (India)"
        count={query.states.length + query.locations.length}
        defaultOpen={false}
      >
        <div className="space-y-3">
          {stateOptions.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-foreground-subtle">
                State / Region
              </p>
              <select
                aria-label="Add Indian state filter"
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  onUpdate({
                    states: query.states.includes(val)
                      ? query.states
                      : [...query.states, val],
                    page: 1,
                  });
                }}
                className="h-8 w-full rounded-md border border-border-strong bg-surface px-2 text-xs text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 cursor-pointer"
              >
                <option value="">Select state to filter...</option>
                {stateOptions.map((st) => (
                  <option key={st} value={st}>
                    {st === "Pan-India" ? "Remote within India (Pan-India)" : st}
                  </option>
                ))}
              </select>
              {query.states.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {query.states.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          states: query.states.filter((s) => s !== st),
                          page: 1,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent cursor-pointer"
                    >
                      <span>{st === "Pan-India" ? "Remote (India)" : st}</span>
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-foreground-subtle">
              Cities
            </p>
            {visibleCities.map((loc) => {
              const id = `${idPrefix}-loc-${loc.slug}`;
              return (
                <div key={loc.id} className="flex items-center gap-2.5">
                  <Checkbox
                    id={id}
                    checked={query.locations.includes(loc.slug)}
                    onCheckedChange={() =>
                      onUpdate({
                        locations: toggleArrayValue(query.locations, loc.slug),
                        page: 1,
                      })
                    }
                  />
                  <Label
                    htmlFor={id}
                    className="flex-1 py-1 text-sm font-normal text-foreground-muted cursor-pointer sm:py-0"
                  >
                    {loc.city}
                  </Label>
                </div>
              );
            })}
          </div>
        </div>
      </CollapsibleFilterGroup>

      {/* Graduation Batch */}
      <CollapsibleFilterGroup
        title="Graduation Batch"
        count={query.batches.length}
        defaultOpen={false}
      >
        <div className="flex flex-wrap gap-1.5">
          {GRADUATION_BATCH_OPTIONS.map((batch) => {
            const active = query.batches.includes(batch);
            return (
              <button
                key={batch}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdate({
                    batches: toggleArrayValue(query.batches, batch),
                    page: 1,
                  })
                }
                className={`rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {batch}
              </button>
            );
          })}
        </div>
      </CollapsibleFilterGroup>

      {/* Education, Branches & Academic Criteria */}
      <CollapsibleFilterGroup
        title="Education & Eligibility"
        count={educationGroupCount}
        defaultOpen={false}
      >
        <div className="space-y-3.5">
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-foreground-subtle">
              Qualification
            </p>
            {EDUCATION_FILTER_OPTIONS.map((edu) => {
              const id = `${idPrefix}-edu-${edu.replace(/[^a-z0-9]/gi, "-").toLowerCase()}`;
              return (
                <div key={edu} className="flex items-center gap-2.5">
                  <Checkbox
                    id={id}
                    checked={query.education.includes(edu)}
                    onCheckedChange={() =>
                      onUpdate({
                        education: toggleArrayValue(query.education, edu),
                        page: 1,
                      })
                    }
                  />
                  <Label
                    htmlFor={id}
                    className="flex-1 py-1 text-sm font-normal text-foreground-muted cursor-pointer sm:py-0"
                  >
                    {edu}
                  </Label>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-border/70 pt-2.5">
            <p className="text-[11px] font-medium text-foreground-subtle">
              Accepted branch / discipline
            </p>
            <div className="flex flex-wrap gap-1.5">
              {BRANCH_FILTER_OPTIONS.map((branch) => {
                const active = query.branches.includes(branch);
                return (
                  <button
                    key={branch}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdate({
                        branches: toggleArrayValue(query.branches, branch),
                        page: 1,
                      })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                    }`}
                  >
                    {branch}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-border/70 pt-2.5">
            <div className="flex items-start gap-2.5">
              <Checkbox
                id={`${idPrefix}-academic-disclosed`}
                className="mt-0.5"
                checked={query.hasAcademicCriteria}
                onCheckedChange={(checked) =>
                  onUpdate({
                    hasAcademicCriteria: checked === true,
                    page: 1,
                  })
                }
              />
              <Label
                htmlFor={`${idPrefix}-academic-disclosed`}
                className="text-xs font-normal leading-snug text-foreground-muted cursor-pointer"
              >
                Disclosed academic / backlog criteria only
              </Label>
            </div>
          </div>
        </div>
      </CollapsibleFilterGroup>

      {/* Source Platform */}
      {sources.length > 0 ? (
        <CollapsibleFilterGroup
          title="Source Platform"
          count={query.sources.length}
          defaultOpen={false}
        >
          <div className="space-y-2">
            {sources.map((source) => {
              const id = `${idPrefix}-src-${source.slug}`;
              return (
                <div key={source.id} className="flex items-start gap-2.5">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={query.sources.includes(source.slug)}
                    onCheckedChange={() =>
                      onUpdate({
                        sources: toggleArrayValue(query.sources, source.slug),
                        page: 1,
                      })
                    }
                  />
                  <Label
                    htmlFor={id}
                    className="flex-1 py-1 text-sm font-normal leading-snug text-foreground-muted cursor-pointer sm:py-0"
                  >
                    {source.name}
                  </Label>
                </div>
              );
            })}
          </div>
        </CollapsibleFilterGroup>
      ) : null}
    </div>
  );
}
