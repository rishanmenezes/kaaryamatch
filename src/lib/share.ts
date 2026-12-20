import { getOpportunityCanonicalUrl } from "@/lib/canonical-url";

export interface OpportunityShareInput {
  slug: string;
  title: string;
  companyName: string;
  summary?: string | null;
  locationText?: string | null;
  employmentTypeLabel?: string | null;
}

export interface OpportunitySharePayload {
  title: string;
  text: string;
  url: string;
  whatsappUrl: string;
}

/**
 * Builds clean, encoded share payloads pointing strictly to the canonical
 * production opportunity URL (never preview URLs or tracking query params).
 */
export function buildOpportunitySharePayload(
  input: OpportunityShareInput
): OpportunitySharePayload {
  const url = getOpportunityCanonicalUrl(input.slug);
  const title = `${input.title} — ${input.companyName}`;

  const metaParts = [
    input.employmentTypeLabel?.trim(),
    input.locationText?.trim(),
  ].filter(Boolean);

  const summaryClean = (input.summary ?? "").replace(/\s+/g, " ").trim();
  const shortSummary =
    summaryClean.length > 160
      ? `${summaryClean.slice(0, 157).trimEnd()}…`
      : summaryClean;

  const textLines = [
    title,
    metaParts.length > 0 ? metaParts.join(" · ") : null,
    shortSummary || null,
  ].filter((line): line is string => Boolean(line));

  const text = textLines.join("\n");
  const whatsappText = `${text}\n\n${url}`;

  return {
    title,
    text,
    url,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(whatsappText)}`,
  };
}
