import type { OpportunityDetailView } from "@/types/domain";
import { siteConfig } from "@/config/site";
import { getOpportunityCanonicalUrl } from "@/lib/canonical-url";
import { getDeadlineUrgency } from "./formatters";
import { isSafeExternalUrl } from "./utils";

const JSON_LD_EMPLOYMENT_TYPE: Partial<Record<string, string>> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  internship: "INTERN",
};

const JSON_LD_SALARY_UNIT: Partial<Record<string, string>> = {
  annual: "YEAR",
  monthly: "MONTH",
  hourly: "HOUR",
};

/**
 * Pure Schema.org JobPosting JSON-LD builder.
 *
 * Emits structured data only for currently open
 * listings whose deadline has not passed. Uses `originalPostedAt` when known
 * and emits `baseSalary` only when explicitly disclosed with amount + period.
 */
export function buildJobPostingJsonLd(
  detail: OpportunityDetailView,
  referenceNowMs?: number
): Record<string, unknown> | null {
  const { opportunity, company, locations, sourceReferences } = detail;
  const isDeadlinePast =
    getDeadlineUrgency(opportunity.applicationDeadline, referenceNowMs) ===
    "past";

  const isActivePublicListing =
    (opportunity.status === "published" ||
      opportunity.status === "closing_soon") &&
    !isDeadlinePast;

  if (!isActivePublicListing) {
    return null;
  }

  const primaryRef =
    sourceReferences.find((r) => r.isPrimary) ?? sourceReferences[0] ?? null;

  const salaryUnit = opportunity.compensation.period
    ? JSON_LD_SALARY_UNIT[opportunity.compensation.period]
    : undefined;
  const hasDisclosedBaseSalary =
    (opportunity.compensation.kind === "salary_range" ||
      opportunity.compensation.kind === "stipend_range") &&
    Boolean(salaryUnit) &&
    (opportunity.compensation.minAmount !== null ||
      opportunity.compensation.maxAmount !== null);

  const physicalLocations = locations.filter((loc) => !loc.isRemoteProxy);
  if (
    !company.name.trim() ||
    (opportunity.workMode !== "remote" && physicalLocations.length === 0)
  ) {
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    url: getOpportunityCanonicalUrl(opportunity.slug),
    title: opportunity.title,
    description:
      opportunity.description.length > 0
        ? opportunity.description.join("\n\n")
        : opportunity.summary,
    datePosted: opportunity.originalPostedAt ?? opportunity.firstDiscoveredAt,
    validThrough: opportunity.applicationDeadline ?? undefined,
    directApply: false,
    employmentType: JSON_LD_EMPLOYMENT_TYPE[opportunity.employmentType],
    identifier: primaryRef?.externalJobId
      ? {
          "@type": "PropertyValue",
          name: company.name,
          value: primaryRef.externalJobId,
        }
      : undefined,
    hiringOrganization: {
      "@type": "Organization",
      name: company.name,
      sameAs: isSafeExternalUrl(company.websiteUrl) ? company.websiteUrl : undefined,
      logo: isSafeExternalUrl(company.logoUrl)
        ? company.logoUrl
        : company.logoUrl && /^\/company-logos\/[a-z0-9-]+\.(?:png|svg|webp|jpe?g)$/i.test(company.logoUrl)
          ? `${siteConfig.url.replace(/\/+$/, "")}${company.logoUrl}`
          : undefined,
    },
    jobLocationType:
      opportunity.workMode === "remote" ? "TELECOMMUTE" : undefined,
    applicantLocationRequirements:
      opportunity.workMode === "remote"
        ? { "@type": "Country", name: "IN" }
        : undefined,
    jobLocation:
      physicalLocations.length > 0
        ? physicalLocations.map((loc) => ({
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: loc.city,
              addressRegion: loc.state,
              addressCountry: "IN",
            },
          }))
        : undefined,
    baseSalary: hasDisclosedBaseSalary
      ? {
          "@type": "MonetaryAmount",
          currency: "INR",
          value: {
            "@type": "QuantitativeValue",
            minValue: opportunity.compensation.minAmount ?? undefined,
            maxValue: opportunity.compensation.maxAmount ?? undefined,
            unitText: salaryUnit,
          },
        }
      : undefined,
  };
}
