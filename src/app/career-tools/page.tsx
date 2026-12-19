import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, Building2, ShieldCheck } from "lucide-react";
import { getAiExtractionConfig } from "@/lib/env";
import { Badge } from "@/components/ui/badge";
import { ReadinessChecklist } from "@/components/tools/readiness-checklist";
import { SearchQueryBuilder } from "@/components/tools/search-query-builder";
import { ResumeAnalyzer } from "@/components/tools/resume-analyzer";
import { OfferComparator } from "@/components/tools/offer-comparator";

export const metadata: Metadata = {
  title: "Career Tools",
  description:
    "Open-access, browser-based job search, resume readiness, skills gap, and CTC comparison utilities for Indian candidates—zero account or login required.",
  alternates: { canonical: "/career-tools" },
};

const plannedTools = [
  {
    title: "Official Domain Verification Helper",
    description:
      "Cross-check recruitment links against verified employer domains to help candidates avoid fraudulent fee-charging impersonation sites.",
    icon: ShieldCheck,
  },
  {
    title: "Employer Career Page Directory",
    description:
      "Jump directly to official career portals across private industry, manufacturing groups, banks, and public sector undertakings.",
    icon: Building2,
  },
] as const;

export default function CareerToolsPage() {
  const aiConfig = getAiExtractionConfig();
  const aiConfigured = aiConfig.provider !== "heuristic" && Boolean(aiConfig.apiKey);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
          Career Tools
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          Practical preparation utilities for Indian job seekers. Every tool
          here works without creating an account, storing personal documents,
          or sharing data with third parties.
        </p>
      </div>

      <section
        aria-labelledby="available-tools-heading"
        className="mt-8 space-y-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id="available-tools-heading"
            className="text-lg font-semibold tracking-[-0.02em] text-foreground"
          >
            Available now (privacy-first)
          </h2>
          <Badge variant="accent">No login</Badge>
        </div>

        <div id="resume-analyzer" className="scroll-mt-24">
          <ResumeAnalyzer aiConfigured={aiConfigured} />
        </div>

        <div id="offer-comparator" className="scroll-mt-24">
          <OfferComparator />
        </div>

        <div id="readiness-checklist" className="scroll-mt-24">
          <ReadinessChecklist />
        </div>

        <div id="search-builder" className="scroll-mt-24">
          <SearchQueryBuilder />
        </div>
      </section>

      <section
        aria-labelledby="planned-tools-heading"
        className="mt-12 border-t border-border pt-10"
      >
        <h2
          id="planned-tools-heading"
          className="text-lg font-semibold tracking-[-0.02em] text-foreground"
        >
          Planned roadmap utilities
        </h2>
        <p className="mt-1 text-sm text-foreground-muted">
          Remaining lightweight candidate helpers scoped for future releases.
          Calendar <code className="font-mono text-xs">.ics</code> export is
          already live on the Hiring Calendar, and eligibility matching lives on
          Jobs.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/hiring-calendar"
            className="group flex flex-col rounded-lg border border-accent-border/70 bg-surface p-5 transition-colors hover:border-accent"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-md border border-accent-border bg-accent-soft text-accent">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </div>
              <Badge variant="accent">Available</Badge>
            </div>
            <h3 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-accent">
              <span>Hiring Calendar Export (.ics)</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
              Export upcoming exam windows, walk-in interview dates, and
              application close timestamps as standard .ics calendar files.
            </p>
          </Link>
          {plannedTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <article
                key={tool.title}
                className="flex flex-col rounded-lg border border-border bg-surface p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface-muted text-foreground-subtle">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <Badge variant="neutral">Planned</Badge>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-foreground">
                  {tool.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
                  {tool.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
