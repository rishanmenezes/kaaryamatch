import type { LocationPrecisionLevel } from "@/lib/geo/distance";

export interface SampleCoordinateRecord {
  lat: number;
  lon: number;
  precisionLevel: LocationPrecisionLevel;
}

/**
 * DEVELOPMENT / TEST-ONLY coordinates for sample fixtures.
 * Never exposed to client responses directly and never inserted into production Supabase.
 *
 * Covers:
 * - opp-1: Bengaluru city centre (approx city_center)
 * - opp-2: Hybrid Koramangala Bengaluru (~5 km from MG Road — exact_workplace)
 * - opp-10: Hybrid Electronic City Bengaluru (~17 km from MG Road — locality)
 * - opp-3: Pune exact workplace
 * - opp-4: Chennai city centre
 * - opp-5: Hyderabad HITEC City exact workplace
 * - opp-6: Kochi city centre
 * - opp-7: Gurugram exact workplace
 * - opp-8: Ahmedabad postal_code area
 * - opp-9: Delhi NCR locality
 * - opp-11: Mumbai exact workplace
 * - opp-12: Remote (India) — intentionally omitted so it appears ONLY in Remote group
 * - opp-13: Jaipur on-site — intentionally omitted to exercise missing_coords_count
 */
export const SAMPLE_OPPORTUNITY_COORDINATES: Record<string, SampleCoordinateRecord> = {
  "opp-1": { lat: 12.9716, lon: 77.5946, precisionLevel: "city_center" },
  "opp-2": { lat: 12.9352, lon: 77.6245, precisionLevel: "exact_workplace" },
  "opp-3": { lat: 18.5204, lon: 73.8567, precisionLevel: "exact_workplace" },
  "opp-4": { lat: 13.0827, lon: 80.2707, precisionLevel: "city_center" },
  "opp-5": { lat: 17.4401, lon: 78.3489, precisionLevel: "exact_workplace" },
  "opp-6": { lat: 9.9312, lon: 76.2673, precisionLevel: "city_center" },
  "opp-7": { lat: 28.4595, lon: 77.0266, precisionLevel: "exact_workplace" },
  "opp-8": { lat: 23.0225, lon: 72.5714, precisionLevel: "postal_code" },
  "opp-9": { lat: 28.6139, lon: 77.209, precisionLevel: "locality" },
  "opp-10": { lat: 12.8452, lon: 77.6602, precisionLevel: "locality" },
  "opp-11": { lat: 19.076, lon: 72.8777, precisionLevel: "exact_workplace" },
};
