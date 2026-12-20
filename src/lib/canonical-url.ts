import { siteConfig } from "@/config/site";
import { slugify } from "@/lib/utils";

/**
 * Single source of truth for permanent canonical opportunity URLs.
 * Every opportunity category (jobs, internships, government, PSU,
 * apprenticeships, graduate programmes, off-campus, walk-ins) shares
 * `/opportunities/[slug]`.
 */
export function getOpportunityPath(slug: string): string {
  return `/opportunities/${encodeURIComponent(slug)}`;
}

/**
 * Returns the absolute production canonical URL using `siteConfig.url`.
 * Never uses request headers or Netlify deploy-preview hostnames so shared
 * links always point to the permanent production domain.
 */
export function getOpportunityCanonicalUrl(slug: string): string {
  return `${siteConfig.url}${getOpportunityPath(slug)}`;
}

/**
 * Extracts a stable 8-character lowercase hex identifier from an immutable
 * opportunity ID (UUID or deterministic fallback for non-UUID sample IDs).
 */
export function deriveStableIdSuffix(id: string): string {
  const hex = id.toLowerCase().replace(/[^0-9a-f]/g, "");
  if (hex.length >= 8) {
    return hex.slice(0, 8);
  }
  // Deterministic 32-bit FNV-1a hex digest for non-UUID test identifiers
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function truncateSlug(value: string, maxLen: number): string {
  const cleaned = slugify(value);
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen).replace(/-+$/, "");
  const lastDash = sliced.lastIndexOf("-");
  return lastDash > maxLen * 0.6 ? sliced.slice(0, lastDash) : sliced;
}

/**
 * Builds a readable, globally unique canonical slug combining title,
 * optional company name, and the immutable ID suffix:
 * e.g. `software-engineer-acme-a1b2c3d4`.
 */
export function buildCanonicalOpportunitySlug(input: {
  id: string;
  title: string;
  companyName?: string | null;
}): string {
  const suffix = deriveStableIdSuffix(input.id);
  const titlePart = truncateSlug(input.title, 56) || "opportunity";
  const companyPart = input.companyName
    ? truncateSlug(input.companyName, 28)
    : "";

  return companyPart
    ? `${titlePart}-${companyPart}-${suffix}`
    : `${titlePart}-${suffix}`;
}

export function hasStableIdSuffix(slug: string, id: string): boolean {
  const suffix = deriveStableIdSuffix(id);
  return slug.toLowerCase().endsWith(`-${suffix}`);
}
