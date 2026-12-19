"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { useToast } from "@/components/shared/toast-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const PRESETS = [
  {
    label: "Fresher Core Eng",
    role: "Graduate Engineer Trainee, Junior Electrical Engineer",
    location: "Pune OR Bengaluru OR Chennai",
    exclude: "senior unpaid",
  },
  {
    label: "Remote Internships",
    role: "Software Intern, Design Intern",
    location: "Remote OR India",
    exclude: "unpaid fee",
  },
  {
    label: "PSU / Govt Notice",
    role: "Direct Recruitment, Junior Engineer",
    location: "New Delhi OR Jaipur OR Pan-India",
    exclude: "coaching",
  },
  {
    label: "BFSI & Credit",
    role: "Credit Risk Analyst, Banking Associate",
    location: "Mumbai OR Gurugram",
    exclude: "commission",
  },
] as const;

export function SearchQueryBuilder() {
  const { notify } = useToast();
  const [role, setRole] = React.useState("Graduate Engineer Trainee");
  const [location, setLocation] = React.useState("Pune OR Bengaluru");
  const [exclude, setExclude] = React.useState("unpaid consultancy");
  const [copied, setCopied] = React.useState(false);

  const query = React.useMemo(() => {
    const parts: string[] = [];
    if (role.trim()) {
      const cleaned = role
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (s.includes(" ") ? `"${s}"` : s));
      if (cleaned.length > 0) {
        parts.push(cleaned.length > 1 ? `(${cleaned.join(" OR ")})` : cleaned[0]!);
      }
    }
    if (location.trim()) {
      parts.push(`(${location.trim()})`);
    }
    if (exclude.trim()) {
      const excluded = exclude
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => `-${s}`);
      parts.push(...excluded);
    }
    return parts.join(" ");
  }, [role, location, exclude]);

  async function handleCopy() {
    if (!query || !navigator.clipboard) return;
    await navigator.clipboard.writeText(query);
    setCopied(true);
    notify("Search string copied", "accent");
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Boolean Job Search String Builder
          </h3>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Generate clean expressions for official career portals or web search
            engines. Runs entirely in your browser.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-medium text-foreground-subtle">Presets:</span>
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setRole(p.role);
              setLocation(p.location);
              setExclude(p.exclude);
            }}
            className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground cursor-pointer"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="bool-role" className="text-xs">
            Roles (comma-separated)
          </Label>
          <Input
            id="bool-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Data Analyst, SQL"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bool-loc" className="text-xs">
            Cities / Modes
          </Label>
          <Input
            id="bool-loc"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Chennai OR Remote"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bool-exclude" className="text-xs">
            Exclude terms
          </Label>
          <Input
            id="bool-exclude"
            value={exclude}
            onChange={(e) => setExclude(e.target.value)}
            placeholder="e.g. unpaid senior"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <code className="break-all font-mono text-xs text-foreground">
          {query || "Enter a role, location, or excluded term above."}
        </code>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          disabled={!query}
          className="shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
