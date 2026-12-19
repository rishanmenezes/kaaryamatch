import type {
  SourceCategory,
  SourceRedistributionStatus,
} from "@/types/domain";

export const SOURCE_CATEGORIES: readonly SourceCategory[] = [
  "company_career_page",
  "greenhouse",
  "lever",
  "ashby",
  "smartrecruiters",
  "linkedin",
  "indeed",
  "glassdoor",
  "naukri",
  "apna",
  "foundit",
  "internshala",
  "government_recruitment",
  "other_permitted",
] as const;

export const SOURCE_REDISTRIBUTION_STATUSES: readonly SourceRedistributionStatus[] = [
  "employer_authorized",
  "licensed_feed",
  "public_api_permitted",
  "manual_curation_permitted",
  "link_only_reference",
  "permission_required",
  "restricted_no_republication",
] as const;

/**
 * Platforms where automated scraping is strictly prohibited without explicit
 * written authorization from the platform operator.
 */
export const SCRAPING_RESTRICTED_CATEGORIES: ReadonlySet<SourceCategory> = new Set([
  "linkedin",
  "indeed",
  "glassdoor",
  "naukri",
  "apna",
  "foundit",
  "internshala",
]);

export interface SourceGovernanceAssessment {
  canRepublishDescription: boolean;
  canLinkAsReference: boolean;
  canAutomateCollection: boolean;
  requiresPermissionReview: boolean;
  badgeVariant: "accent" | "warning" | "danger" | "neutral";
  guidance: string;
}

/**
 * Evaluates what curators may legally store/display for a source.
 * Public visibility alone NEVER implies permission to copy or republish full
 * job descriptions.
 */
export function assessSourceGovernance(
  category: SourceCategory,
  status: SourceRedistributionStatus
): SourceGovernanceAssessment {
  const scrapingBlocked = SCRAPING_RESTRICTED_CATEGORIES.has(category);

  switch (status) {
    case "employer_authorized":
      return {
        canRepublishDescription: true,
        canLinkAsReference: true,
        canAutomateCollection: !scrapingBlocked,
        requiresPermissionReview: false,
        badgeVariant: "accent",
        guidance:
          "Direct employer authorization recorded. Full structured details may be published with attribution to the official application URL.",
      };
    case "licensed_feed":
      return {
        canRepublishDescription: true,
        canLinkAsReference: true,
        canAutomateCollection: !scrapingBlocked,
        requiresPermissionReview: false,
        badgeVariant: "accent",
        guidance:
          "Covered by a licensed feed agreement. Respect attribution, expiry, and retention clauses in the referenced terms URL.",
      };
    case "public_api_permitted":
      return {
        canRepublishDescription: true,
        canLinkAsReference: true,
        canAutomateCollection: !scrapingBlocked,
        requiresPermissionReview: false,
        badgeVariant: "accent",
        guidance:
          "Permitted public API. Keep collection inside documented rate limits and attribution requirements.",
      };
    case "manual_curation_permitted":
      return {
        canRepublishDescription: true,
        canLinkAsReference: true,
        canAutomateCollection: false,
        requiresPermissionReview: false,
        badgeVariant: "accent",
        guidance:
          "Human-curated structured summaries permitted with attribution. Automated scraping remains disabled.",
      };
    case "link_only_reference":
      return {
        canRepublishDescription: false,
        canLinkAsReference: true,
        canAutomateCollection: false,
        requiresPermissionReview: true,
        badgeVariant: "warning",
        guidance:
          "Link-only reference. Do NOT republish verbatim descriptions from this platform — store attribution URL and verify core facts directly with the employer.",
      };
    case "permission_required":
      return {
        canRepublishDescription: false,
        canLinkAsReference: true,
        canAutomateCollection: false,
        requiresPermissionReview: true,
        badgeVariant: "warning",
        guidance:
          "Data rights not yet confirmed. Public visibility does NOT imply republication permission. Review terms before publishing any copy.",
      };
    case "restricted_no_republication":
      return {
        canRepublishDescription: false,
        canLinkAsReference: false,
        canAutomateCollection: false,
        requiresPermissionReview: true,
        badgeVariant: "danger",
        guidance:
          "Restricted source — no republication or automated collection allowed. Keep paused unless explicit written authorization is obtained.",
      };
  }
}

/**
 * Returns whether creating a public opportunity from this source requires
 * blocking full-text republication or showing a mandatory compliance warning.
 */
export function evaluateIntakeSourcePolicy(
  category: SourceCategory | null | undefined,
  status: SourceRedistributionStatus | null | undefined
): { level: "ok" | "warn" | "block"; message: string } {
  if (!category || !status) {
    return {
      level: "warn",
      message:
        "Select a discovery source with confirmed redistribution rights before publishing.",
    };
  }

  if (status === "restricted_no_republication") {
    return {
      level: "block",
      message:
        "This source is marked Restricted — no republication. Switch to an employer-authorized source or obtain written permission first.",
    };
  }

  if (status === "permission_required") {
    return {
      level: "warn",
      message:
        "Permission required: verify platform terms or locate the employer's direct career page before republishing.",
    };
  }

  if (status === "link_only_reference") {
    return {
      level: "warn",
      message:
        "Link-only reference: use this source strictly for attribution and independently verify employer facts before publishing.",
    };
  }

  if (SCRAPING_RESTRICTED_CATEGORIES.has(category)) {
    return {
      level: "ok",
      message:
        "Manual curation active. Never scrape or fetch protected pages from this platform automatically.",
    };
  }

  return {
    level: "ok",
    message: "Source rights allow manual structured curation with attribution.",
  };
}
