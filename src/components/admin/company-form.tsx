"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import type { Company, Location, SectorType } from "@/types/domain";
import { slugify } from "@/lib/utils";
import { sectorLabels } from "@/lib/formatters";
import { upsertCompanyAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CompanyLogo } from "@/components/shared/company-logo";

interface CompanyFormProps {
  initial?: (Company & { locationIds: string[] }) | null;
  locations: Location[];
}

const SECTORS: SectorType[] = [
  "private",
  "public_sector",
  "government",
  "non_profit",
];

export function CompanyForm({ initial, locations }: CompanyFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState(initial?.name ?? "");
  const [slug, setSlug] = React.useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = React.useState(Boolean(initial));
  const [sector, setSector] = React.useState<SectorType>(
    initial?.sector ?? "private"
  );
  const [industry, setIndustry] = React.useState(initial?.industry ?? "");
  const [description, setDescription] = React.useState(
    initial?.description ?? ""
  );
  const [headquartersCity, setHeadquartersCity] = React.useState(
    initial?.headquartersCity ?? ""
  );
  const [headquartersState, setHeadquartersState] = React.useState(
    initial?.headquartersState ?? ""
  );
  const [companySizeLabel, setCompanySizeLabel] = React.useState(
    initial?.companySizeLabel ?? ""
  );
  const [logoUrl, setLogoUrl] = React.useState(initial?.logoUrl ?? "");
  const [websiteUrl, setWebsiteUrl] = React.useState(initial?.websiteUrl ?? "");
  const [careersUrl, setCareersUrl] = React.useState(initial?.careersUrl ?? "");
  const [isVerified, setIsVerified] = React.useState(
    Boolean(initial?.isVerified)
  );
  const [locationIds, setLocationIds] = React.useState<string[]>(
    initial?.locationIds ?? []
  );

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  function toggleLocation(id: string) {
    setLocationIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    const res = await upsertCompanyAction({
      id: initial?.id ?? null,
      name,
      slug,
      sector,
      industry,
      description,
      headquartersCity,
      headquartersState,
      companySizeLabel,
      logoUrl,
      websiteUrl,
      careersUrl,
      isVerified,
      locationIds,
    });

    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? "Unable to save company.");
      return;
    }

    setSuccess("Company saved successfully.");
    if (!initial && res.data?.id) {
      router.push(`/admin/companies/${res.data.id}/edit`);
    } else {
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-accent-border bg-accent-soft px-4 py-3 text-sm text-accent"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      ) : null}

      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          Organization Identity
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cmp-name">Company name *</Label>
            <Input
              id="cmp-name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
              placeholder="Official employer name"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cmp-slug">URL slug *</Label>
            <Input
              id="cmp-slug"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              className="font-mono text-xs"
              placeholder="employer-name"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cmp-sector">Sector *</Label>
            <select
              id="cmp-sector"
              value={sector}
              onChange={(e) => setSector(e.target.value as SectorType)}
              className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground cursor-pointer"
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {sectorLabels[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cmp-industry">Industry *</Label>
            <Input
              id="cmp-industry"
              required
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Industrial Manufacturing, BFSI, Healthcare"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cmp-desc">Description</Label>
            <textarea
              id="cmp-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Factual overview of the organization (never invent claims)."
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25"
            />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          Websites, Logo & Verification
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cmp-website">Official website URL</Label>
            <Input
              id="cmp-website"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://company.example"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cmp-careers">Official careers page URL</Label>
            <Input
              id="cmp-careers"
              type="url"
              value={careersUrl}
              onChange={(e) => setCareersUrl(e.target.value)}
              placeholder="https://careers.company.example"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cmp-logo">Logo URL (optional https:// image)</Label>
            <div className="flex items-center gap-3">
              <CompanyLogo name={name || "Company"} logoUrl={logoUrl} size="md" />
              <Input
                id="cmp-logo"
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://cdn.company.example/logo.png"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:col-span-2">
            <Checkbox
              id="cmp-verified"
              checked={isVerified}
              onCheckedChange={(v) => setIsVerified(v === true)}
            />
            <Label htmlFor="cmp-verified" className="font-normal cursor-pointer">
              Verified official employer identity
            </Label>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-foreground">
          Headquarters & Office Locations
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="cmp-hq-city">HQ city *</Label>
            <Input
              id="cmp-hq-city"
              required
              value={headquartersCity}
              onChange={(e) => setHeadquartersCity(e.target.value)}
              placeholder="e.g. Pune"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-hq-state">HQ state *</Label>
            <Input
              id="cmp-hq-state"
              required
              value={headquartersState}
              onChange={(e) => setHeadquartersState(e.target.value)}
              placeholder="e.g. Maharashtra"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cmp-size">Company size label (optional)</Label>
            <Input
              id="cmp-size"
              value={companySizeLabel}
              onChange={(e) => setCompanySizeLabel(e.target.value)}
              placeholder="Leave blank if undisclosed"
            />
          </div>
        </div>

        {locations.length > 0 ? (
          <div className="mt-5">
            <p className="mb-2 text-xs font-medium text-foreground-subtle">
              Listed Indian office hubs
            </p>
            <div className="flex flex-wrap gap-2">
              {locations.map((loc) => {
                const selected = locationIds.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleLocation(loc.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-border-strong bg-surface text-foreground-muted hover:bg-surface-muted"
                    }`}
                  >
                    {loc.city}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/admin/companies")}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving...</span>
            </>
          ) : initial ? (
            "Save changes"
          ) : (
            "Create company"
          )}
        </Button>
      </div>
    </form>
  );
}
