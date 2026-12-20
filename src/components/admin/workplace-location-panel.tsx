"use client";

import * as React from "react";
import { Loader2, MapPin, Trash2 } from "lucide-react";
import {
  clearAdminOpportunityLocationAction,
  resolveAdminWorkplaceQueryAction,
  saveAdminOpportunityLocationAction,
} from "@/app/admin/actions";
import type { LocationPrecisionLevel } from "@/lib/geo/distance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/select";

export interface ExistingWorkplaceLocation {
  latitude: number;
  longitude: number;
  precisionLevel: LocationPrecisionLevel;
  displayLabel: string;
  geocodingSource: string;
  geocodedAt: string;
}

const PRECISION_OPTIONS: Array<{ value: LocationPrecisionLevel; label: string }> = [
  { value: "exact_workplace", label: "Exact workplace / campus" },
  { value: "locality", label: "Locality / neighbourhood" },
  { value: "postal_code", label: "PIN code area" },
  { value: "city_center", label: "City centre (approx.)" },
];

export function WorkplaceLocationPanel({
  opportunityId,
  workMode,
  initial,
  migrationPending,
}: {
  opportunityId: string;
  workMode: string;
  initial: ExistingWorkplaceLocation | null;
  migrationPending: boolean;
}) {
  const [query, setQuery] = React.useState(initial?.displayLabel ?? "");
  const [lat, setLat] = React.useState(initial ? String(initial.latitude) : "");
  const [lon, setLon] = React.useState(initial ? String(initial.longitude) : "");
  const [precision, setPrecision] = React.useState<LocationPrecisionLevel>(
    initial?.precisionLevel ?? "locality"
  );
  const [displayLabel, setDisplayLabel] = React.useState(initial?.displayLabel ?? "");
  const [source, setSource] = React.useState(initial?.geocodingSource ?? "manual_admin");
  const [saved, setSaved] = React.useState<ExistingWorkplaceLocation | null>(initial);
  const [resolving, setResolving] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleResolve() {
    if (query.trim().length < 2) {
      setMessage({ type: "err", text: "Enter a city, locality, or 6-digit PIN code to resolve." });
      return;
    }
    setMessage(null);
    setResolving(true);
    const res = await resolveAdminWorkplaceQueryAction(query.trim());
    setResolving(false);
    if (!res.ok || !res.data) {
      setMessage({ type: "err", text: res.error ?? "Could not resolve location." });
      return;
    }
    setLat(String(res.data.lat));
    setLon(String(res.data.lon));
    setPrecision(res.data.precisionLevel);
    setDisplayLabel(res.data.label);
    setSource(res.data.source);
    setMessage({
      type: "ok",
      text: `Resolved via ${res.data.source === "nominatim_osm" ? "OpenStreetMap Nominatim" : "built-in city reference"}. Review and save to confirm.`,
    });
  }

  async function handleSave() {
    setMessage(null);
    setSaving(true);
    const res = await saveAdminOpportunityLocationAction({
      opportunityId,
      latitude: Number(lat),
      longitude: Number(lon),
      precisionLevel: precision,
      displayLabel,
      geocodingSource: source,
    });
    setSaving(false);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error ?? "Could not save coordinates." });
      return;
    }
    setSaved({
      latitude: Number(lat),
      longitude: Number(lon),
      precisionLevel: precision,
      displayLabel,
      geocodingSource: source,
      geocodedAt: new Date().toISOString(),
    });
    setMessage({ type: "ok", text: "Workplace coordinates saved in protected store." });
  }

  async function handleClear() {
    setMessage(null);
    setSaving(true);
    const res = await clearAdminOpportunityLocationAction(opportunityId);
    setSaving(false);
    if (!res.ok) {
      setMessage({ type: "err", text: res.error ?? "Could not clear coordinates." });
      return;
    }
    setSaved(null);
    setLat("");
    setLon("");
    setDisplayLabel("");
    setMessage({ type: "ok", text: "Coordinates cleared. Role remains searchable by city filter." });
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            Workplace Location Coordinates (Nearby Search)
          </h2>
        </div>
        {saved ? (
          <Badge variant="accent">
            {PRECISION_OPTIONS.find((p) => p.value === saved.precisionLevel)?.label ??
              saved.precisionLevel}
          </Badge>
        ) : workMode === "remote" ? (
          <Badge variant="neutral">Remote — no coordinates needed</Badge>
        ) : (
          <Badge variant="warning">Needs location resolution</Badge>
        )}
      </div>

      <p className="mt-1.5 text-xs text-foreground-muted">
        Stored privately and never returned as raw coordinates to public visitors.
        Publishing is never blocked if coordinates are unavailable.
      </p>

      {migrationPending ? (
        <p className="mt-3 rounded-md border border-warning/40 bg-warning-soft/50 px-3 py-2 text-xs text-foreground">
          Apply migration <code className="font-mono">20261220120000_canonical_slugs_and_nearby_locations.sql</code> in Supabase before saving workplace coordinates.
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Electronic City Bengaluru, or 570001"
          aria-label="Workplace location lookup query"
        />
        <Button
          type="button"
          variant="outline"
          disabled={resolving}
          onClick={handleResolve}
          className="shrink-0"
        >
          {resolving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
          <span>Resolve location</span>
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="wl-label">Display label</Label>
          <Input id="wl-label" value={displayLabel} onChange={(e) => setDisplayLabel(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="wl-precision">Precision</Label>
          <AppSelect
            id="wl-precision"
            value={precision}
            onValueChange={(v) => setPrecision(v as LocationPrecisionLevel)}
            options={PRECISION_OPTIONS}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="wl-lat">Latitude</Label>
          <Input id="wl-lat" type="number" step="0.000001" value={lat} onChange={(e) => setLat(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="wl-lon">Longitude</Label>
          <Input id="wl-lon" type="number" step="0.000001" value={lon} onChange={(e) => setLon(e.target.value)} />
        </div>
      </div>

      {message ? (
        <p
          role="status"
          className={`mt-3 text-xs ${message.type === "ok" ? "text-accent" : "text-danger"}`}
        >
          {message.text}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={saving || !lat || !lon} onClick={handleSave}>
          Save workplace coordinates
        </Button>
        {saved ? (
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={handleClear} className="text-danger hover:text-danger">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
