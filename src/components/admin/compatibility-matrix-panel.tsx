"use client";

import * as React from "react";
import { ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import { SOURCE_COMPATIBILITY_MATRIX } from "@/lib/integrations/compatibility-matrix";
import { compatibilityClassLabels } from "@/lib/formatters";
import type { IntegrationCompatibilityClass } from "@/types/domain";
import { Badge } from "@/components/ui/badge";

function cleanProse(text: string): string {
  return text.replaceAll("`", "");
}

function classBadgeVariant(
  cls: IntegrationCompatibilityClass
): "accent" | "warning" | "danger" | "neutral" {
  switch (cls) {
    case "authorized_api":
    case "authorized_employer_integration":
      return "accent";
    case "licensed_commercial_feed":
    case "written_permission_required":
      return "warning";
    case "restricted_do_not_integrate":
      return "danger";
    default:
      return "neutral";
  }
}

export function CompatibilityMatrixPanel() {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-4 text-xs text-foreground-muted">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-accent"
          aria-hidden="true"
        />
        <p>
          Classification audited against official provider documentation and
          public terms (Dec 2026). Publicly readable endpoints do{" "}
          <strong className="text-foreground">not</strong> automatically grant
          commercial redistribution rights. Restricted platforms stay strictly
          manual link-only references with zero automated scraping.
        </p>
      </div>

      {/* Mobile card list */}
      <div className="space-y-3 lg:hidden">
        {SOURCE_COMPATIBILITY_MATRIX.map((entry) => (
          <article
            key={entry.id}
            className="rounded-lg border border-border bg-surface p-4 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">
                  {entry.name}
                </h3>
                <p className="mt-0.5 text-foreground-muted">{entry.accessType}</p>
              </div>
              <Badge variant={classBadgeVariant(entry.compatibilityClass)}>
                {compatibilityClassLabels[entry.compatibilityClass]}
              </Badge>
            </div>
            <dl className="mt-3 space-y-2 border-t border-border pt-3">
              <div>
                <dt className="font-semibold text-foreground">Auth & Terms</dt>
                <dd className="text-foreground-muted">{cleanProse(entry.authRequirement)}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Redistribution</dt>
                <dd className="text-foreground-muted">
                  {cleanProse(entry.redistributionSummary)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Attribution</dt>
                <dd className="text-foreground-muted">
                  {cleanProse(entry.attributionObligations)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Rate limits & Pricing</dt>
                <dd className="text-foreground-muted">
                  {cleanProse(entry.rateLimits)} · {cleanProse(entry.pricingSummary)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Retention</dt>
                <dd className="text-foreground-muted">
                  {cleanProse(entry.dataRetentionPolicy)}
                </dd>
              </div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-3">
              <a
                href={entry.officialDocsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                <span>Official docs</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              {entry.termsUrl ? (
                <a
                  href={entry.termsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-foreground-muted hover:text-foreground hover:underline"
                >
                  <span>Terms</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-lg border border-border bg-surface lg:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/60 uppercase tracking-wider text-foreground-subtle">
              <tr>
                <th className="px-4 py-3 font-semibold">Platform / Provider</th>
                <th className="px-4 py-3 font-semibold">Classification</th>
                <th className="px-4 py-3 font-semibold">Auth & Redistribution</th>
                <th className="px-4 py-3 font-semibold">Limits & Pricing</th>
                <th className="px-4 py-3 font-semibold">Attribution & Retention</th>
                <th className="px-4 py-3 font-semibold">Links</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border align-top">
              {SOURCE_COMPATIBILITY_MATRIX.map((entry) => (
                <tr key={entry.id} className="hover:bg-surface-muted/35">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{entry.name}</p>
                    <p className="mt-0.5 text-foreground-muted">
                      {entry.accessType}
                    </p>
                    <p className="mt-1 text-[11px] text-foreground-subtle">
                      Coverage: {cleanProse(entry.geographicCoverage)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={classBadgeVariant(entry.compatibilityClass)}>
                      {compatibilityClassLabels[entry.compatibilityClass]}
                    </Badge>
                    {entry.compatibilityClass === "restricted_do_not_integrate" ? (
                      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-danger">
                        <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                        No scraping
                      </p>
                    ) : entry.requiresApiCredentials ? (
                      <p className="mt-1.5 text-[11px] text-warning">
                        API key required
                      </p>
                    ) : entry.requiresEmployerOptIn ? (
                      <p className="mt-1.5 text-[11px] text-foreground-subtle">
                        Employer opt-in required
                      </p>
                    ) : null}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-foreground-muted">
                    <p>{cleanProse(entry.authRequirement)}</p>
                    <p className="mt-1 text-foreground-subtle">
                      {cleanProse(entry.redistributionSummary)}
                    </p>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-foreground-muted">
                    <p>{cleanProse(entry.rateLimits)}</p>
                    <p className="mt-1 text-foreground-subtle">
                      {cleanProse(entry.pricingSummary)}
                    </p>
                  </td>
                  <td className="max-w-xs px-4 py-3 text-foreground-muted">
                    <p>{cleanProse(entry.attributionObligations)}</p>
                    <p className="mt-1 text-foreground-subtle">
                      {cleanProse(entry.dataRetentionPolicy)}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col gap-1.5">
                      <a
                        href={entry.officialDocsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        <span>Docs</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      {entry.termsUrl ? (
                        <a
                          href={entry.termsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-foreground-muted hover:text-foreground hover:underline"
                        >
                          <span>Terms</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
