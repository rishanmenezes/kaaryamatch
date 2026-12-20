export type LocationPrecisionLevel =
  | "exact_workplace"
  | "locality"
  | "city_center"
  | "postal_code";

export const NEARBY_RADIUS_OPTIONS = [10, 25, 50, 100] as const;
export type NearbyRadiusKm = (typeof NEARBY_RADIUS_OPTIONS)[number];
export const DEFAULT_NEARBY_RADIUS_KM: NearbyRadiusKm = 25;

const EARTH_RADIUS_KM = 6371.0088;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Accurate great-circle Haversine distance in kilometers.
 */
export function haversineDistanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = Math.min(
    1,
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  );
  return EARTH_RADIUS_KM * 2 * Math.asin(Math.sqrt(h));
}

export function roundDistanceKm(distanceKm: number): number {
  return Math.round(distanceKm * 10) / 10;
}

export function computeBoundingBox(
  lat: number,
  lon: number,
  radiusKm: number
): { latMin: number; latMax: number; lonMin: number; lonMax: number } {
  const latDelta = radiusKm / 111.045;
  const cosLat = Math.max(0.01, Math.cos(toRadians(lat)));
  const lonDelta = radiusKm / (111.045 * cosLat);
  return {
    latMin: Math.max(-90, lat - latDelta),
    latMax: Math.min(90, lat + latDelta),
    lonMin: Math.max(-180, lon - lonDelta),
    lonMax: Math.min(180, lon + lonDelta),
  };
}

export function isValidCoordinates(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Rough India bounding box (includes islands) for sanity-checking manual inputs.
 */
export function isRoughlyInIndia(lat: number, lon: number): boolean {
  return lat >= 6.0 && lat <= 38.0 && lon >= 68.0 && lon <= 98.0;
}

export function isIndianPinCode(input: string): boolean {
  return /^[1-9]\d{5}$/.test(input.trim());
}

export function formatApproxDistance(
  distanceKm: number | null | undefined,
  precision?: LocationPrecisionLevel | null
): string | null {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm)) {
    return null;
  }
  const rounded = distanceKm < 1 ? "< 1 km" : `~${distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm)} km`;
  if (precision === "city_center") {
    return `${rounded} (approx. city centre)`;
  }
  if (precision === "postal_code") {
    return `${rounded} (approx. PIN area)`;
  }
  if (precision === "locality") {
    return `${rounded} (approx. locality)`;
  }
  return rounded;
}
