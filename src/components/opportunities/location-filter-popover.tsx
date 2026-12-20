"use client";

import * as React from "react";
import { Loader2, LocateFixed, MapPin, X } from "lucide-react";
import {
  DEFAULT_NEARBY_RADIUS_KM,
  NEARBY_RADIUS_OPTIONS,
  type LocationPrecisionLevel,
  type NearbyRadiusKm,
} from "@/lib/geo/distance";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Ephemeral nearby-location state held STRICTLY in React memory for the active
 * search. Never written to localStorage, sessionStorage, cookies, URLs, or
 * candidate preferences.
 */
export interface ActiveNearbyLocation {
  label: string;
  lat: number;
  lon: number;
  radiusKm: NearbyRadiusKm;
  precisionLevel: LocationPrecisionLevel;
  source: "browser_gps" | "india_city_reference" | "nominatim_osm";
  attribution: string | null;
}

interface LocationFilterPopoverProps {
  activeLocation: ActiveNearbyLocation | null;
  onApplyLocation: (location: ActiveNearbyLocation) => void;
  onChangeRadius: (radiusKm: NearbyRadiusKm) => void;
  onClear: () => void;
}

export function LocationFilterPopover({
  activeLocation,
  onApplyLocation,
  onChangeRadius,
  onClear,
}: LocationFilterPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [manualQuery, setManualQuery] = React.useState("");
  const [selectedRadius, setSelectedRadius] = React.useState<NearbyRadiusKm>(
    activeLocation?.radiusKm ?? DEFAULT_NEARBY_RADIUS_KM
  );
  const [locatingGps, setLocatingGps] = React.useState(false);
  const [resolvingManual, setResolvingManual] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const currentRadius = activeLocation?.radiusKm ?? selectedRadius;

  function handleRadiusPick(rad: NearbyRadiusKm) {
    setSelectedRadius(rad);
    if (activeLocation) {
      onChangeRadius(rad);
    }
  }

  function handleUseCurrentLocation() {
    setError(null);

    if (typeof window === "undefined") return;
    if (!window.isSecureContext) {
      setError(
        "Current location requires a secure HTTPS connection. Enter your city or PIN code instead."
      );
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setError(
        "Location access is not supported in this browser. Enter your city or PIN code instead."
      );
      return;
    }

    setLocatingGps(true);
    let settled = false;
    const hardStop = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setLocatingGps(false);
        setError(
          "Location request timed out. Enter your city or PIN code below."
        );
      }
    }, 12000);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardStop);
        setLocatingGps(false);

        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          setError(
            "Unable to read valid coordinates. Enter your city or PIN code instead."
          );
          return;
        }

        onApplyLocation({
          label: "your location",
          lat,
          lon,
          radiusKm: currentRadius,
          precisionLevel: "exact_workplace",
          source: "browser_gps",
          attribution: null,
        });
        setOpen(false);
      },
      (geoErr) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(hardStop);
        setLocatingGps(false);

        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            "Location permission was denied. You can still enter a city or 6-digit PIN code below."
          );
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          setError(
            "Your location is currently unavailable. Enter a city or 6-digit PIN code below."
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setError(
            "Location request timed out. Try again or enter a city or 6-digit PIN code."
          );
        } else {
          setError(
            "Could not detect your location. Enter a city or 6-digit PIN code below."
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 120000,
      }
    );
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = manualQuery.trim();
    if (trimmed.length < 2) {
      setError("Enter an Indian city name or 6-digit PIN code.");
      return;
    }

    setError(null);
    setResolvingManual(true);
    try {
      const res = await fetch("/api/location/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ query: trimmed }),
      });
      const json = (await res.json()) as {
        label?: string;
        lat?: number;
        lon?: number;
        precisionLevel?: LocationPrecisionLevel;
        source?: "india_city_reference" | "nominatim_osm";
        attribution?: string | null;
        error?: string;
      };

      if (!res.ok || json.lat === undefined || json.lon === undefined || !json.label) {
        setError(
          json.error ??
            "Could not find that city or PIN code in India. Try a major city name."
        );
        return;
      }

      onApplyLocation({
        label: json.label,
        lat: json.lat,
        lon: json.lon,
        radiusKm: currentRadius,
        precisionLevel: json.precisionLevel ?? "city_center",
        source: json.source ?? "india_city_reference",
        attribution: json.attribution ?? null,
      });
      setManualQuery("");
      setOpen(false);
    } catch {
      setError("Network error while resolving location. Try again shortly.");
    } finally {
      setResolvingManual(false);
    }
  }

  const busy = locatingGps || resolvingManual;

  return (
    <div className="inline-flex shrink-0 items-center">
      <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setError(null); }}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={activeLocation ? "accent" : "outline"}
            className={cn(
              "h-10 shrink-0 rounded-lg",
              activeLocation && "rounded-r-none border-r-0 pr-2.5"
            )}
            aria-label={
              activeLocation
                ? `Nearby location: ${activeLocation.label}, ${activeLocation.radiusKm} km`
                : "Location"
            }
          >
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-[140px] truncate">
              {activeLocation
                ? `${activeLocation.label === "your location" ? "Near me" : activeLocation.label} · ${activeLocation.radiusKm} km`
                : "Location"}
            </span>
          </Button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-80 space-y-4 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Find opportunities near you
              </h2>
              <p className="mt-0.5 text-[11.5px] text-foreground-muted">
                Used only for this search and never saved or added to URLs.
              </p>
            </div>
          </div>

          {/* Current location GPS trigger (never runs automatically) */}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full justify-center"
            disabled={busy}
            onClick={handleUseCurrentLocation}
          >
            {locatingGps ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="h-4 w-4 text-accent" aria-hidden="true" />
            )}
            <span>
              {locatingGps ? "Checking location…" : "Use my current location"}
            </span>
          </Button>

          <div className="relative flex items-center">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            <span className="px-2.5 text-[11px] uppercase tracking-wider text-foreground-subtle">
              or
            </span>
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>

          {/* Manual city or 6-digit Indian PIN code (one-shot submit only) */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label
              htmlFor="nearby-manual-location"
              className="block text-xs font-medium text-foreground"
            >
              Enter city or PIN code
            </label>
            <div className="flex gap-2">
              <Input
                id="nearby-manual-location"
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="e.g. Bengaluru, Mysuru, or Pune"
                maxLength={120}
                autoComplete="off"
                disabled={busy}
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                className="h-9 shrink-0 px-3"
                disabled={busy}
              >
                {resolvingManual ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  "Apply"
                )}
              </Button>
            </div>
          </form>

          {/* Radius options */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-foreground">Search radius</p>
            <div
              role="group"
              aria-label="Search radius"
              className="grid grid-cols-4 gap-1.5"
            >
              {NEARBY_RADIUS_OPTIONS.map((rad) => {
                const active = currentRadius === rad;
                return (
                  <button
                    key={rad}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleRadiusPick(rad)}
                    className={cn(
                      "rounded-lg border py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer",
                      active
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-border bg-surface text-foreground-muted hover:border-border-strong hover:text-foreground"
                    )}
                  >
                    {rad} km
                  </button>
                );
              })}
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs leading-relaxed text-danger"
            >
              {error}
            </p>
          ) : null}

          {activeLocation ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-center text-xs text-foreground-muted hover:text-foreground"
              onClick={() => {
                onClear();
                setOpen(false);
              }}
            >
              Search anywhere in India
            </Button>
          ) : null}

          {activeLocation?.attribution ? (
            <p className="text-[10.5px] text-foreground-subtle">
              Location data {activeLocation.attribution}
            </p>
          ) : null}
        </PopoverContent>
      </Popover>

      {activeLocation ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear location filter"
          title="Search anywhere in India"
          className="inline-flex h-10 w-8 items-center justify-center rounded-r-lg border border-accent-border bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
