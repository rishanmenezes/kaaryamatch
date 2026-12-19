"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MapPin, Search } from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface SearchBarProps {
  defaultQuery?: string;
  defaultLocation?: string;
  defaultEmploymentType?: string;
  targetPath?: string;
  variant?: "hero" | "compact";
  className?: string;
}

export function SearchBar({
  defaultQuery = "",
  defaultLocation = "",
  defaultEmploymentType = "",
  targetPath = "/jobs",
  variant = "hero",
  className,
}: SearchBarProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState(defaultQuery);
  const [location, setLocation] = React.useState(defaultLocation);
  const [employmentType, setEmploymentType] = React.useState(
    defaultEmploymentType
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (location) params.set("location", location);
    if (employmentType) params.set("employmentType", employmentType);
    const qs = params.toString();
    router.push(qs ? `${targetPath}?${qs}` : targetPath);
  }

  return (
    <form
      onSubmit={handleSubmit}
      action={targetPath}
      method="GET"
      role="search"
      aria-label="Search opportunities in India"
      className={cn(
        "rounded-xl border border-border-strong bg-surface transition-all focus-within:border-accent/70 focus-within:ring-4 focus-within:ring-accent/10",
        variant === "hero" ? "surface-shadow p-2" : "p-1.5",
        className
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-2",
          variant === "hero"
            ? "md:flex-row md:items-center md:gap-0"
            : "sm:flex-row sm:items-center sm:gap-2"
        )}
      >
        <div className="relative flex flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-foreground-subtle"
            aria-hidden="true"
          />
          <label htmlFor={`search-q-${variant}`} className="sr-only">
            Job title, company, skill, or location
          </label>
          <input
            id={`search-q-${variant}`}
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Job title, company, skill, or keyword"
            className={cn(
              "w-full rounded-lg bg-transparent pl-10 pr-3 text-sm text-foreground placeholder:text-foreground-subtle focus:outline-none",
              variant === "hero" ? "h-12" : "h-9"
            )}
          />
        </div>

        {variant === "hero" ? (
          <div className="hidden h-7 w-px bg-border md:block" aria-hidden="true" />
        ) : null}

        <div
          className={cn(
            "relative flex items-center",
            variant === "hero"
              ? "border-t border-border pt-2 md:w-48 md:border-t-0 md:pt-0"
              : "sm:w-44"
          )}
        >
          <MapPin
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-foreground-subtle"
            aria-hidden="true"
          />
          <label htmlFor={`search-loc-${variant}`} className="sr-only">
            Location in India
          </label>
          <select
            id={`search-loc-${variant}`}
            name="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={cn(
              "w-full appearance-none rounded-lg bg-transparent pl-10 pr-8 text-sm text-foreground focus:outline-none cursor-pointer",
              variant === "hero" ? "h-12" : "h-9 border border-border"
            )}
          >
            <option value="" className="bg-surface text-foreground">
              All India
            </option>
            {siteConfig.popularLocations.map((loc) => (
              <option
                key={loc.slug}
                value={loc.slug}
                className="bg-surface text-foreground"
              >
                {loc.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-foreground-subtle"
            aria-hidden="true"
          />
        </div>

        {variant === "hero" ? (
          <>
            <div className="hidden h-7 w-px bg-border md:block" aria-hidden="true" />
            <div className="relative flex items-center border-t border-border pt-2 md:w-44 md:border-t-0 md:pt-0">
              <label htmlFor="search-type-hero" className="sr-only">
                Opportunity type
              </label>
              <select
                id="search-type-hero"
                name="employmentType"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="h-12 w-full appearance-none rounded-lg bg-transparent pl-3.5 pr-8 text-sm text-foreground focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-surface text-foreground">
                  All types
                </option>
                <option value="full_time" className="bg-surface text-foreground">
                  Full-time
                </option>
                <option value="internship" className="bg-surface text-foreground">
                  Internship
                </option>
                <option value="off_campus" className="bg-surface text-foreground">
                  Off-campus Drive
                </option>
                <option value="walk_in" className="bg-surface text-foreground">
                  Walk-in Interview
                </option>
                <option value="graduate_trainee" className="bg-surface text-foreground">
                  Graduate Trainee
                </option>
                <option value="apprenticeship" className="bg-surface text-foreground">
                  Apprenticeship
                </option>
                <option value="government" className="bg-surface text-foreground">
                  Government / PSU
                </option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-foreground-subtle"
                aria-hidden="true"
              />
            </div>
          </>
        ) : null}

        <Button
          type="submit"
          size={variant === "hero" ? "lg" : "sm"}
          className={cn(
            "rounded-lg transition-transform active:scale-[0.98]",
            variant === "hero" ? "h-12 w-full md:ml-1.5 md:w-auto md:px-7" : "h-9 px-4"
          )}
        >
          Search
        </Button>
      </div>
    </form>
  );
}
