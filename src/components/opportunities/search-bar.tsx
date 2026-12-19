"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MapPin, Search } from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/select";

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
          <label htmlFor={`search-loc-${variant}`} className="sr-only">
            Location in India
          </label>
          <AppSelect
            id={`search-loc-${variant}`}
            name="location"
            value={location}
            onValueChange={setLocation}
            aria-label="Location in India"
            leadingIcon={<MapPin className="h-4 w-4" />}
            options={[
              { value: "", label: "All India" },
              ...siteConfig.popularLocations.map((loc) => ({
                value: loc.slug,
                label: loc.name,
              })),
            ]}
            className={cn(
              "w-full text-sm",
              variant === "hero"
                ? "h-12 border-0 bg-transparent shadow-none hover:border-0 focus-visible:ring-0 data-[state=open]:ring-0"
                : "h-9 border border-border"
            )}
          />
        </div>

        {variant === "hero" ? (
          <>
            <div className="hidden h-7 w-px bg-border md:block" aria-hidden="true" />
            <div className="relative flex items-center border-t border-border pt-2 md:w-48 md:border-t-0 md:pt-0">
              <label htmlFor="search-type-hero" className="sr-only">
                Opportunity type
              </label>
              <AppSelect
                id="search-type-hero"
                name="employmentType"
                value={employmentType}
                onValueChange={setEmploymentType}
                aria-label="Opportunity type"
                options={[
                  { value: "", label: "All types" },
                  { value: "full_time", label: "Full-time" },
                  { value: "internship", label: "Internship" },
                  { value: "off_campus", label: "Off-campus Drive" },
                  { value: "walk_in", label: "Walk-in Interview" },
                  { value: "graduate_trainee", label: "Graduate Trainee" },
                  { value: "apprenticeship", label: "Apprenticeship" },
                  { value: "government", label: "Government / PSU" },
                ]}
                className="h-12 w-full border-0 bg-transparent shadow-none hover:border-0 focus-visible:ring-0 data-[state=open]:ring-0"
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
