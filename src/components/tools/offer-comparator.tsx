"use client";

import * as React from "react";
import { Calculator } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface OfferDraft {
  label: string;
  fixedAnnualInr: string;
  variableAnnualInr: string;
  joiningBonusInr: string;
  monthlyStipendInr: string;
  workMode: string;
}

const DEFAULT_OFFERS: OfferDraft[] = [
  { label: "Offer A", fixedAnnualInr: "", variableAnnualInr: "", joiningBonusInr: "", monthlyStipendInr: "", workMode: "Hybrid" },
  { label: "Offer B", fixedAnnualInr: "", variableAnnualInr: "", joiningBonusInr: "", monthlyStipendInr: "", workMode: "On-site" },
];

function num(v: string): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function OfferComparator() {
  const [offers, setOffers] = React.useState<OfferDraft[]>(DEFAULT_OFFERS);

  function updateOffer(idx: number, patch: Partial<OfferDraft>) {
    setOffers((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  return (
    <section
      aria-labelledby="offer-comparator-heading"
      className="rounded-xl border border-border bg-surface p-5 sm:p-6"
    >
      <div className="flex items-center gap-2">
        <Calculator className="h-4 w-4 text-accent" aria-hidden="true" />
        <h2
          id="offer-comparator-heading"
          className="text-base font-semibold tracking-[-0.015em] text-foreground"
        >
          Offer & CTC Breakdown Comparator
        </h2>
      </div>
      <p className="mt-1 text-xs text-foreground-muted">
        Compare disclosed fixed pay, variable bonus, joining bonus, and
        internship stipend side-by-side locally. Does not estimate taxes, PF, or
        company-specific deductions.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {offers.map((offer, idx) => {
          const fixed = num(offer.fixedAnnualInr);
          const variable = num(offer.variableAnnualInr);
          const joining = num(offer.joiningBonusInr);
          const stipend = num(offer.monthlyStipendInr);
          const totalCtc = fixed + variable + joining;
          const monthlyFixedGross = Math.round(fixed / 12);

          return (
            <div
              key={idx}
              className="space-y-3 rounded-lg border border-border bg-surface-muted/35 p-4"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor={`offer-label-${idx}`}>Label</Label>
                  <Input
                    id={`offer-label-${idx}`}
                    value={offer.label}
                    onChange={(e) => updateOffer(idx, { label: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`offer-mode-${idx}`}>Work mode</Label>
                  <select
                    id={`offer-mode-${idx}`}
                    value={offer.workMode}
                    onChange={(e) => updateOffer(idx, { workMode: e.target.value })}
                    className="h-9 w-full rounded-md border border-border-strong bg-surface px-2.5 text-sm text-foreground"
                  >
                    <option value="On-site">On-site</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Remote">Remote</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`offer-fixed-${idx}`}>Fixed annual (₹)</Label>
                  <Input
                    id={`offer-fixed-${idx}`}
                    type="number"
                    min="0"
                    placeholder="e.g. 800000"
                    value={offer.fixedAnnualInr}
                    onChange={(e) => updateOffer(idx, { fixedAnnualInr: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`offer-var-${idx}`}>Variable annual (₹)</Label>
                  <Input
                    id={`offer-var-${idx}`}
                    type="number"
                    min="0"
                    placeholder="e.g. 100000"
                    value={offer.variableAnnualInr}
                    onChange={(e) => updateOffer(idx, { variableAnnualInr: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`offer-join-${idx}`}>Joining bonus (₹)</Label>
                  <Input
                    id={`offer-join-${idx}`}
                    type="number"
                    min="0"
                    placeholder="e.g. 50000"
                    value={offer.joiningBonusInr}
                    onChange={(e) => updateOffer(idx, { joiningBonusInr: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`offer-stip-${idx}`}>Monthly stipend (₹)</Label>
                  <Input
                    id={`offer-stip-${idx}`}
                    type="number"
                    min="0"
                    placeholder="e.g. 30000"
                    value={offer.monthlyStipendInr}
                    onChange={(e) => updateOffer(idx, { monthlyStipendInr: e.target.value })}
                  />
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs tabular-nums">
                <div>
                  <dt className="text-foreground-subtle">Year-1 Total (pre-tax)</dt>
                  <dd className="font-semibold text-foreground">{formatInr(totalCtc)}</dd>
                </div>
                <div>
                  <dt className="text-foreground-subtle">Est. Fixed Gross / mo</dt>
                  <dd className="font-semibold text-accent">
                    {stipend > 0 && fixed === 0
                      ? `${formatInr(stipend)} (stipend)`
                      : formatInr(monthlyFixedGross)}
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}
