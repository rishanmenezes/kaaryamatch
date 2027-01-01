import "server-only";
import { createClient } from "@supabase/supabase-js";
import { siteConfig } from "@/config/site";
import { getSupabaseServiceConfig } from "@/lib/env";
import {
  isIndianPinCode,
  isRoughlyInIndia,
  isValidCoordinates,
  type LocationPrecisionLevel,
} from "@/lib/geo/distance";
import { lookupIndianCityCenter } from "@/lib/geo/india-cities";

export interface ResolvedLocationResult {
  ok: true;
  label: string;
  lat: number;
  lon: number;
  precisionLevel: LocationPrecisionLevel;
  source: "india_city_reference" | "nominatim_osm";
  attribution: string | null;
}

export interface ResolvedLocationError {
  ok: false;
  code:
    | "invalid_query"
    | "not_found"
    | "rate_limited"
    | "provider_unavailable"
    | "outside_india";
  message: string;
}

export interface GeocoderRpcClient {
  rpc(
    fn: string,
    args: Record<string, unknown>
  ): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
}

export interface GeocoderDeps {
  getServiceClient?: () => GeocoderRpcClient | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org";
const MIN_REQUEST_INTERVAL_MS = 1100;
const MEMORY_CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const CACHE_MAX_ENTRIES = 500;
const RAW_COORDINATE_PAIR_RE = /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/;

const UNAVAILABLE_MANUAL_FALLBACK =
  "PIN code and locality lookup is currently unavailable. Choose a major Indian city (such as Bengaluru, Mysuru, Pune, or Mumbai) to search nearby.";

interface MemoryCacheEntry {
  expiresAt: number;
  result: ResolvedLocationResult | ResolvedLocationError;
}

const memoryCache = new Map<string, MemoryCacheEntry>();

function getCacheKey(query: string): string {
  const trimmed = query.trim().toLowerCase().replace(/\s+/g, " ");
  return isIndianPinCode(trimmed) ? `pin:${trimmed}` : `q:${trimmed}`;
}

function setMemoryCache(
  key: string,
  result: ResolvedLocationResult | ResolvedLocationError,
  nowMs: number
) {
  if (memoryCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    expiresAt: nowMs + MEMORY_CACHE_TTL_MS,
    result,
  });
}

export function clearGeocoderMemoryCache() {
  memoryCache.clear();
}

function getDefaultServiceClient(): GeocoderRpcClient | null {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type SlotOutcome = "acquired" | "denied" | "unavailable";

/**
 * Strictly fail-closed application-wide rate-limit gate.
 *
 * External Nominatim requests are permitted ONLY when the database-backed
 * `public.acquire_geocode_slot` RPC atomically returns boolean `true`.
 * There is intentionally NO per-instance in-memory timer fallback.
 */
async function acquireSharedRateLimitSlot(
  sb: GeocoderRpcClient | null
): Promise<SlotOutcome> {
  if (!sb) {
    return "unavailable";
  }

  try {
    const { data, error } = await sb.rpc("acquire_geocode_slot", {
      p_provider: "nominatim_osm",
      p_min_interval_ms: MIN_REQUEST_INTERVAL_MS,
    });
    if (error || typeof data !== "boolean") {
      return "unavailable";
    }
    return data ? "acquired" : "denied";
  } catch {
    return "unavailable";
  }
}

/**
 * Policy-compliant, fail-closed server-side geocoder for explicit ONE-SHOT
 * manual location submissions and admin workplace resolution.
 *
 * Rules enforced:
 * - Zero autocomplete usage (only called on explicit form submit).
 * - Rejects raw latitude/longitude pairs so GPS coordinates are never forwarded.
 * - Built-in 56-city Indian city-centre reference checked first (zero external
 *   or database call; always labeled `precisionLevel: "city_center"`).
 * - Caches results in memory and in Supabase `private.geocoding_cache` when
 *   configured.
 * - External OpenStreetMap Nominatim calls are strictly disabled unless an
 *   atomic, database-backed >= 1.1s shared rate-limit slot is acquired.
 * - Zero per-instance rate-limit fallback and zero retries.
 * - Sends identifiable User-Agent + Referer headers with OSM attribution.
 */
export async function resolveManualLocationQueryWithDeps(
  rawQuery: string,
  options?: { allowExternal?: boolean },
  deps?: GeocoderDeps
): Promise<ResolvedLocationResult | ResolvedLocationError> {
  const nowMs = (deps?.now ?? Date.now)();
  const fetchFn = deps?.fetchImpl ?? fetch;
  const getClient = deps?.getServiceClient ?? getDefaultServiceClient;

  const query = rawQuery.trim().replace(/\s+/g, " ");
  if (query.length < 2 || query.length > 120) {
    return {
      ok: false,
      code: "invalid_query",
      message: "Enter a city name or 6-digit Indian PIN code.",
    };
  }

  // Never forward raw latitude/longitude strings (e.g. pasted GPS coordinates) to Nominatim.
  if (RAW_COORDINATE_PAIR_RE.test(query)) {
    return {
      ok: false,
      code: "invalid_query",
      message:
        "Enter a city name or 6-digit Indian PIN code instead of numeric coordinates.",
    };
  }

  // 1. Check built-in 56-city Indian reference dictionary first (zero DB / external call).
  if (!isIndianPinCode(query)) {
    const cityMatch = lookupIndianCityCenter(query);
    if (cityMatch) {
      return {
        ok: true,
        label: cityMatch.city,
        lat: cityMatch.lat,
        lon: cityMatch.lon,
        precisionLevel: "city_center",
        source: "india_city_reference",
        attribution: null,
      };
    }
  }

  // 2. Check server memory cache (zero external call on hit).
  const cacheKey = getCacheKey(query);
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.result;
  }

  // 3. Check persistent Supabase cache (when shared DB client is available).
  const sb = getClient();
  if (sb) {
    try {
      const { data, error } = await sb.rpc("geocode_cache_lookup", {
        p_query_key: cacheKey,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as {
          found: boolean;
          latitude: number | null;
          longitude: number | null;
          display_label: string | null;
          precision_level: LocationPrecisionLevel | null;
          source: string;
        };
        if (
          row.found &&
          row.latitude !== null &&
          row.longitude !== null &&
          row.display_label
        ) {
          const hit: ResolvedLocationResult = {
            ok: true,
            label: row.display_label,
            lat: row.latitude,
            lon: row.longitude,
            precisionLevel: row.precision_level ?? "locality",
            source: "nominatim_osm",
            attribution: "© OpenStreetMap contributors",
          };
          setMemoryCache(cacheKey, hit, nowMs);
          return hit;
        }
        if (!row.found) {
          const miss: ResolvedLocationError = {
            ok: false,
            code: "not_found",
            message: "We could not locate that city or PIN code in India.",
          };
          setMemoryCache(cacheKey, miss, nowMs);
          return miss;
        }
      }
    } catch {
      // Cache lookup failure never authorizes an external call without a shared slot.
    }
  }

  const provider = (
    process.env.GEOCODING_PROVIDER?.trim().toLowerCase() || "nominatim"
  );
  if (
    options?.allowExternal === false ||
    provider === "disabled" ||
    provider === "none"
  ) {
    return {
      ok: false,
      code: "provider_unavailable",
      message: UNAVAILABLE_MANUAL_FALLBACK,
    };
  }

  // 4. Fail closed unless the atomic database-backed >= 1.1s slot is acquired.
  const slotOutcome = await acquireSharedRateLimitSlot(sb);
  if (slotOutcome === "unavailable") {
    return {
      ok: false,
      code: "provider_unavailable",
      message: UNAVAILABLE_MANUAL_FALLBACK,
    };
  }
  if (slotOutcome === "denied") {
    return {
      ok: false,
      code: "rate_limited",
      message:
        "Location lookup is busy. Wait a moment and try again, or pick a major Indian city.",
    };
  }

  const baseUrl = (
    process.env.NOMINATIM_BASE_URL?.trim() || DEFAULT_NOMINATIM_URL
  ).replace(/\/+$/, "");
  const url = new URL(`${baseUrl}/search`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("limit", "1");
  url.searchParams.set("addressdetails", "1");
  if (isIndianPinCode(query)) {
    url.searchParams.set("postalcode", query);
  } else {
    url.searchParams.set("q", query);
  }

  const userAgent =
    process.env.GEOCODING_USER_AGENT?.trim() ||
    `KaaryaMatch/1.0 (+${siteConfig.url}; contact: ${siteConfig.operator.contactEmail})`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetchFn(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": userAgent,
        Referer: siteConfig.url,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (res.status === 429) {
      return {
        ok: false,
        code: "rate_limited",
        message:
          "Location lookup is temporarily rate-limited. Please try again shortly.",
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        code: "provider_unavailable",
        message: UNAVAILABLE_MANUAL_FALLBACK,
      };
    }

    const rawPayload: unknown = await res.json();
    if (!Array.isArray(rawPayload)) {
      return {
        ok: false,
        code: "provider_unavailable",
        message: UNAVAILABLE_MANUAL_FALLBACK,
      };
    }

    const payload = rawPayload as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      type?: string;
      class?: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state_district?: string;
        state?: string;
        postcode?: string;
      };
    }>;

    const first = payload[0];
    if (!first?.lat || !first?.lon) {
      const miss: ResolvedLocationError = {
        ok: false,
        code: "not_found",
        message:
          "No matching location found in India. Try another city or 6-digit PIN code.",
      };
      setMemoryCache(cacheKey, miss, nowMs);
      if (sb) {
        await sb.rpc("geocode_cache_upsert", {
          p_query_key: cacheKey,
          p_found: false,
          p_latitude: null,
          p_longitude: null,
          p_display_label: null,
          p_precision_level: null,
          p_source: "nominatim_osm",
          p_ttl_seconds: 86400,
        });
      }
      return miss;
    }

    const lat = Number(first.lat);
    const lon = Number(first.lon);
    if (!isValidCoordinates(lat, lon) || !isRoughlyInIndia(lat, lon)) {
      return {
        ok: false,
        code: "outside_india",
        message: "Nearby search currently supports locations within India only.",
      };
    }

    const addr = first.address ?? {};
    const primaryPlace =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      addr.county ||
      first.display_name?.split(",")[0] ||
      query;
    const label = isIndianPinCode(query)
      ? `${primaryPlace} (${query})`
      : addr.state && primaryPlace.toLowerCase() !== addr.state.toLowerCase()
        ? `${primaryPlace}, ${addr.state}`
        : primaryPlace;

    const precisionLevel: LocationPrecisionLevel = isIndianPinCode(query)
      ? "postal_code"
      : first.class === "place" && (first.type === "city" || first.type === "town")
        ? "city_center"
        : first.class === "amenity" ||
            first.class === "office" ||
            first.class === "building"
          ? "exact_workplace"
          : "locality";

    const okResult: ResolvedLocationResult = {
      ok: true,
      label: label.slice(0, 120),
      lat,
      lon,
      precisionLevel,
      source: "nominatim_osm",
      attribution: "© OpenStreetMap contributors",
    };

    setMemoryCache(cacheKey, okResult, nowMs);
    if (sb) {
      await sb.rpc("geocode_cache_upsert", {
        p_query_key: cacheKey,
        p_found: true,
        p_latitude: lat,
        p_longitude: lon,
        p_display_label: okResult.label,
        p_precision_level: precisionLevel,
        p_source: "nominatim_osm",
        p_ttl_seconds: 2592000, // 30 days
      });
    }
    return okResult;
  } catch {
    return {
      ok: false,
      code: "provider_unavailable",
      message: UNAVAILABLE_MANUAL_FALLBACK,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveManualLocationQuery(
  rawQuery: string,
  options?: { allowExternal?: boolean }
): Promise<ResolvedLocationResult | ResolvedLocationError> {
  return resolveManualLocationQueryWithDeps(rawQuery, options);
}
