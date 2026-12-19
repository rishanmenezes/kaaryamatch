"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { useToast } from "@/components/shared/toast-provider";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const CHECKLIST_STORAGE_KEY = "kaaryamatch.readiness_checklist.v1";

const CHECKLIST_ITEMS = [
  {
    id: "resume-pdf",
    label: "ATS-friendly single/two-page PDF resume with filename FirstName_LastName_Role.pdf",
  },
  {
    id: "id-proof",
    label: "Valid government photo ID (Aadhaar / PAN / Passport) ready for walk-ins & exams",
  },
  {
    id: "marksheets",
    label: "Consolidated semester mark sheets, provisional certificate, and scanned copies",
  },
  {
    id: "original-link",
    label: "Verified the application URL belongs to the official employer or authorized portal",
  },
  {
    id: "no-fees",
    label: "Confirmed legitimate private-sector employers do not charge placement/security fees",
  },
  {
    id: "deadline-ist",
    label: "Cross-checked closing time in IST (not just the date) and exam/walk-in reporting window",
  },
] as const;

export function ReadinessChecklist() {
  const { notify } = useToast();
  const [checkedIds, setCheckedIds] = React.useState<string[]>([]);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setCheckedIds(parsed as string[]);
        }
      } catch {
        // Ignore storage errors
      }
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        CHECKLIST_STORAGE_KEY,
        JSON.stringify(checkedIds)
      );
    } catch {
      // Ignore storage errors
    }
  }, [checkedIds, hydrated]);

  function toggle(id: string) {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function reset() {
    setCheckedIds([]);
    notify("Checklist reset");
  }

  const completed = checkedIds.length;
  const total = CHECKLIST_ITEMS.length;

  return (
    <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Application Readiness Checklist
          </h3>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Saved locally in your browser—nothing is uploaded to any server.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold tabular-nums text-accent">
            {completed} / {total} ready
          </span>
          {completed > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={reset}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-accent transition-all duration-300"
          style={{ width: `${(completed / total) * 100}%` }}
          aria-hidden="true"
        />
      </div>

      <ul className="mt-4 space-y-3">
        {CHECKLIST_ITEMS.map((item) => {
          const checked = checkedIds.includes(item.id);
          return (
            <li key={item.id} className="flex items-start gap-2.5">
              <Checkbox
                id={`check-${item.id}`}
                checked={checked}
                onCheckedChange={() => toggle(item.id)}
                className="mt-0.5"
              />
              <Label
                htmlFor={`check-${item.id}`}
                className={`text-sm font-normal leading-relaxed cursor-pointer ${
                  checked
                    ? "text-foreground-subtle line-through"
                    : "text-foreground-muted"
                }`}
              >
                {item.label}
              </Label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
