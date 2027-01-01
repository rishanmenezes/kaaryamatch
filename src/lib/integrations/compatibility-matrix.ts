import type {
  ConnectorProvider,
  IntegrationCompatibilityClass,
  SourceCategory,
} from "@/types/domain";

export interface SourceCompatibilityEntry {
  id: string;
  name: string;
  sourceCategory: SourceCategory;
  connectorProvider: ConnectorProvider;
  compatibilityClass: IntegrationCompatibilityClass;
  accessType: string;
  authRequirement: string;
  officialDocsUrl: string;
  termsUrl: string | null;
  redistributionSummary: string;
  attributionObligations: string;
  geographicCoverage: string;
  rateLimits: string;
  pricingSummary: string;
  dataRetentionPolicy: string;
  automationAllowed: boolean;
  requiresEmployerOptIn: boolean;
  requiresApiCredentials: boolean;
  recommendedWorkflow: string;
}

/**
 * Audited source compatibility matrix grounded in official provider docs
 * (reviewed Dec 2026). Public endpoint accessibility never implies blanket
 * legal permission for third-party commercial redistribution.
 */
export const SOURCE_COMPATIBILITY_MATRIX: readonly SourceCompatibilityEntry[] = [
  {
    id: "greenhouse",
    name: "Greenhouse Job Board API",
    sourceCategory: "greenhouse",
    connectorProvider: "greenhouse",
    compatibilityClass: "authorized_employer_integration",
    accessType: "Public employer-board GET API (unauthenticated read)",
    authRequirement: "No API key for GET; explicit employer opt-in / Partner Program recommended for redistribution.",
    officialDocsUrl: "https://developers.greenhouse.io/job-board.html",
    termsUrl: "https://www.greenhouse.com/legal",
    redistributionSummary:
      "Designed for each employer's career site. Only ingest boards where the employer authorizes listing syndication.",
    attributionObligations:
      "Link directly to the employer's hosted Greenhouse application URL (`absolute_url`).",
    geographicCoverage: "Global; filter strictly to Indian locations or India-eligible remote roles.",
    rateLimits: "No published numeric ceiling for public GET (may be throttled for traffic/security; Harvest API is 50 req/10s).",
    pricingSummary: "Free for public GET; Harvest API / Partner Program requires customer or partner relationship.",
    dataRetentionPolicy:
      "Store normalized opportunity fields & attribution URL; retain raw HTML/JSON only when explicitly enabled.",
    automationAllowed: true,
    requiresEmployerOptIn: true,
    requiresApiCredentials: false,
    recommendedWorkflow: "Register authorized employer board token, run health check, sync to Intake and publish after checking.",
  },
  {
    id: "lever",
    name: "Lever Postings API",
    sourceCategory: "lever",
    connectorProvider: "lever",
    compatibilityClass: "authorized_employer_integration",
    accessType: "Public employer-board GET API (?mode=json, global & EU hosts)",
    authRequirement: "No API key for published external postings; CORS restricted to employer domains; employer opt-in required.",
    officialDocsUrl: "https://hire.lever.co/developer/postings",
    termsUrl: "https://www.lever.co/terms/",
    redistributionSummary:
      "Exposes published external postings only (internal/unlisted postings excluded). Third-party redistribution requires employer authorization.",
    attributionObligations:
      "Preserve `hostedUrl` and `applyUrl` pointing back to Lever's hosted posting.",
    geographicCoverage: "Global (`api.lever.co`) and EU (`api.eu.lever.co`); filter strictly to India-eligible roles.",
    rateLimits: "No universal fixed public limit published; use polite pagination (`skip`/`limit`) and bounded backoff on HTTP 429.",
    pricingSummary: "Free for public published-postings GET.",
    dataRetentionPolicy:
      "Strip raw HTML; disable raw payload retention unless written employer permission is recorded.",
    automationAllowed: true,
    requiresEmployerOptIn: true,
    requiresApiCredentials: false,
    recommendedWorkflow: "Register authorized `clientname` + region (`global`/`eu`), sync published external postings to intake.",
  },
  {
    id: "ashby",
    name: "Ashby Public Job Posting API",
    sourceCategory: "ashby",
    connectorProvider: "ashby",
    compatibilityClass: "authorized_employer_integration",
    accessType: "Public employer-board GET API (?includeCompensation=true)",
    authRequirement: "No API key for public boards; third-party board distribution is NOT granted by default — employer opt-in required.",
    officialDocsUrl: "https://developers.ashbyhq.com/docs/public-job-posting-api",
    termsUrl: "https://www.ashbyhq.com/terms",
    redistributionSummary:
      "Explicitly filter `isListed === true` to exclude unlisted/confidential/unpublished roles. Requires employer consent.",
    attributionObligations:
      "Preserve `jobUrl` and `applyUrl`; never relabel non-INR compensation currencies as INR.",
    geographicCoverage: "Global; filter strictly to Indian locations or India-eligible remote roles.",
    rateLimits: "Polite polling recommended; bounded retry/backoff on HTTP 429/5xx.",
    pricingSummary: "Free for public GET endpoint.",
    dataRetentionPolicy:
      "Keep structured fields and plain-text summary/snippet; opt-in raw payload storage only.",
    automationAllowed: true,
    requiresEmployerOptIn: true,
    requiresApiCredentials: false,
    recommendedWorkflow: "Register authorized `jobBoardName`, enforce listed-only filter, review every imported role.",
  },
  {
    id: "smartrecruiters",
    name: "SmartRecruiters Posting API",
    sourceCategory: "smartrecruiters",
    connectorProvider: "smartrecruiters",
    compatibilityClass: "authorized_employer_integration",
    accessType: "Public employer-board GET API (/v1/companies/{id}/postings)",
    authRequirement: "Public GET requires no key for external postings (OAuth/API key only for internal postings). Employer opt-in required.",
    officialDocsUrl: "https://developers.smartrecruiters.com/reference/postings-api",
    termsUrl: "https://www.smartrecruiters.com/legal/terms-of-use/",
    redistributionSummary:
      "Reads active public postings for an employer identifier. Only sync employers with explicit authorization.",
    attributionObligations:
      "Preserve original SmartRecruiters posting URL and employer career application link.",
    geographicCoverage: "Global with structured `location.country` (`IN` / `in`); supports India filtering.",
    rateLimits: "10 requests/second and 8 concurrent requests; monitor `X-RateLimit-*` headers and HTTP 429.",
    pricingSummary: "Free for public postings GET.",
    dataRetentionPolicy:
      "Store normalized metadata + permitted summary; keep raw response retention off by default.",
    automationAllowed: true,
    requiresEmployerOptIn: true,
    requiresApiCredentials: false,
    recommendedWorkflow: "Register authorized `companyIdentifier`, paginate politely (`offset`/`limit`), route to intake.",
  },
  {
    id: "jooble-india",
    name: "Jooble India REST API",
    sourceCategory: "other_permitted",
    connectorProvider: "jooble_india",
    compatibilityClass: "licensed_commercial_feed",
    accessType: "Registered regional REST API (POST https://in.jooble.org/api/{key})",
    authRequirement: "Requires separate regional API key issued via in.jooble.org (awaiting credentials).",
    officialDocsUrl: "https://in.jooble.org/api/about",
    termsUrl: "https://in.jooble.org/terms",
    redistributionSummary:
      "Traffic-acquisition widget/search API. Must follow Jooble regional Terms and acceptable-use clauses.",
    attributionObligations:
      "Display source attribution and direct traffic back via original Jooble redirect links.",
    geographicCoverage: "India-specific index (`in.jooble.org`); secondary India eligibility check still enforced.",
    rateLimits: "Free tier: 100 requests/day per country-domain key (resets midnight UTC). Custom limits via support.",
    pricingSummary: "Free partner tier (100 req/day); no public self-serve paid plan — custom enterprise via Jooble.",
    dataRetentionPolicy:
      "Snippet-only by default (`allow_full_description = false`); avoid permanent raw archival without written approval.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: true,
    recommendedWorkflow: "Await regional API key approval & terms review before enabling (`JOOBLE_API_KEY`).",
  },
  {
    id: "adzuna-india",
    name: "Adzuna India API",
    sourceCategory: "other_permitted",
    connectorProvider: "adzuna_india",
    compatibilityClass: "licensed_commercial_feed",
    accessType: "Registered REST API (GET api.adzuna.com/v1/api/jobs/in/search/{page})",
    authRequirement: "Requires `app_id` & `app_key`. Commercial use beyond 14-day trial requires paid license agreement.",
    officialDocsUrl: "https://developer.adzuna.com/docs/search",
    termsUrl: "https://developer.adzuna.com/terms",
    redistributionSummary:
      "Evaluation, personal, and academic use allowed free; ongoing commercial product use requires written paid license.",
    attributionObligations:
      "Mandatory 'Adzuna' text/logo (min 116×23px badge if logo used) hyperlinked to https://www.adzuna.in.",
    geographicCoverage: "India country endpoint (`/jobs/in/`); salaries in INR when disclosed.",
    rateLimits: "Dashboard-allocated per account (evaluation keys throttled strictly); higher limits via partnership.",
    pricingSummary: "Free evaluation / 14-day commercial trial; custom unpublished commercial pricing thereafter.",
    dataRetentionPolicy:
      "Truncated `description_snippet` only; no persistent mass warehousing without explicit raw-data license.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: true,
    recommendedWorkflow: "Await `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, and post-trial commercial license confirmation.",
  },
  {
    id: "company-career-page",
    name: "Direct Company Career Pages",
    sourceCategory: "company_career_page",
    connectorProvider: "manual_only",
    compatibilityClass: "public_reference_link_only",
    accessType: "Human-reviewed direct employer portal",
    authRequirement: "Manual curation with attribution; no automated scraping.",
    officialDocsUrl: "https://kaaryamatch.netlify.app/sources-and-methodology",
    termsUrl: null,
    redistributionSummary:
      "Human-curated structured facts and concise summaries permitted with link to official career portal.",
    attributionObligations: "Link directly to the employer's official application page.",
    geographicCoverage: "India-focused employers and official campus/off-campus portals.",
    rateLimits: "Human-paced manual curation only.",
    pricingSummary: "No API cost.",
    dataRetentionPolicy: "Preserve manual intake notes privately; publish verified structured facts only.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Add directly via /admin/jobs/new or /admin/intake.",
  },
  {
    id: "government-recruitment",
    name: "Official Government / PSU Notices",
    sourceCategory: "government_recruitment",
    connectorProvider: "manual_only",
    compatibilityClass: "public_reference_link_only",
    accessType: "Human-reviewed official gazette / portal notice",
    authRequirement: "Manual curation from official `.gov.in` / `.nic.in` / PSU portals.",
    officialDocsUrl: "https://kaaryamatch.netlify.app/sources-and-methodology",
    termsUrl: null,
    redistributionSummary:
      "Structured summaries referencing official recruitment notifications permitted; verify corrigenda regularly.",
    attributionObligations: "Link directly to official government/PSU notification PDF or portal.",
    geographicCoverage: "All-India and state-level public-sector recruitment.",
    rateLimits: "Human-paced manual curation only.",
    pricingSummary: "No API cost.",
    dataRetentionPolicy: "Keep links and dates verified; never fabricate vacancies or relaxations.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Add directly via /admin/jobs/new or /admin/intake with accurate deadlines.",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    sourceCategory: "linkedin",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "No public job-search API (closed ATS partner posting API only)",
    authRequirement: "User Agreement §8.2 prohibits bots, scrapers, extensions, and unauthorized copying.",
    officialDocsUrl: "https://www.linkedin.com/developers/",
    termsUrl: "https://www.linkedin.com/legal/user-agreement",
    redistributionSummary:
      "Do NOT scrape or copy full job descriptions. Link-only attribution reference pending independent employer verification.",
    attributionObligations: "Attribute original discovery link only; redirect to employer's direct career page where available.",
    geographicCoverage: "Global (manual India discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No public self-serve commercial search API.",
    dataRetentionPolicy: "Do NOT store scraped descriptions or automated extracts.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake; confirm facts directly with employer.",
  },
  {
    id: "indeed",
    name: "Indeed",
    sourceCategory: "indeed",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Legacy Publisher API sunsetted; GraphQL API partner-gated only",
    authRequirement: "Written Indeed partnership required; automated crawling/scraping strictly prohibited.",
    officialDocsUrl: "https://developer.indeed.com/",
    termsUrl: "https://www.indeed.com/legal",
    redistributionSummary:
      "Do NOT scrape or integrate via unauthorized proxies/SERP wrappers. Manual link-only workflow only.",
    attributionObligations: "Keep source attribution separate from official employer application URL.",
    geographicCoverage: "Global (manual India discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "Partner-gated only.",
    dataRetentionPolicy: "Do NOT copy or archive protected Indeed descriptions.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake; verify on employer site.",
  },
  {
    id: "glassdoor",
    name: "Glassdoor",
    sourceCategory: "glassdoor",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Closed ecosystem (aligned with Indeed / Recruit Holdings)",
    authRequirement: "Terms forbid scraping, harvesting, or automated extraction of listings/salaries/reviews.",
    officialDocsUrl: "https://www.glassdoor.co.in/",
    termsUrl: "https://www.glassdoor.com/about/terms.htm",
    redistributionSummary:
      "Do NOT scrape or copy full job descriptions. Link-only attribution reference only.",
    attributionObligations: "Attribution link only; verify compensation directly with employer.",
    geographicCoverage: "Global (manual India discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No public job-search API.",
    dataRetentionPolicy: "Do NOT retain scraped listings or reviews.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake.",
  },
  {
    id: "naukri",
    name: "Naukri.com",
    sourceCategory: "naukri",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Closed platform (enterprise Resdex APIs require paid corporate contracts)",
    authRequirement: "Terms prohibit bots, automated access, and scraping of recruiter listings.",
    officialDocsUrl: "https://www.naukri.com/",
    termsUrl: "https://www.naukri.com/termsconditions",
    redistributionSummary:
      "Do NOT scrape or copy full job descriptions. Manual link-only attribution reference only.",
    attributionObligations: "Link back to discovery listing and prefer employer's official career portal.",
    geographicCoverage: "India (manual discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No open public read API.",
    dataRetentionPolicy: "Do NOT copy or archive protected listings.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake.",
  },
  {
    id: "apna",
    name: "Apna",
    sourceCategory: "apna",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Closed mobile/web platform (employer-gated only)",
    authRequirement: "No public developer search API; terms prohibit automated extraction.",
    officialDocsUrl: "https://apna.co/",
    termsUrl: "https://apna.co/terms",
    redistributionSummary:
      "Do NOT scrape or automate OTP-gated pages. Retain manual link-only reference workflow.",
    attributionObligations: "Attribute discovery URL; never bypass access controls.",
    geographicCoverage: "India (manual discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No public API.",
    dataRetentionPolicy: "Do NOT store scraped payloads.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake.",
  },
  {
    id: "foundit",
    name: "Foundit",
    sourceCategory: "foundit",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Closed job platform (no open public read API)",
    authRequirement: "Written permission required; scraping restricted.",
    officialDocsUrl: "https://www.foundit.in/",
    termsUrl: "https://www.foundit.in/info/terms-of-use",
    redistributionSummary:
      "Retain manual link-only reference workflow unless licensed feed is executed.",
    attributionObligations: "Link back for attribution only.",
    geographicCoverage: "India (manual discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No public API.",
    dataRetentionPolicy: "Do NOT copy full job descriptions without license.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake.",
  },
  {
    id: "internshala",
    name: "Internshala",
    sourceCategory: "internshala",
    connectorProvider: "manual_only",
    compatibilityClass: "restricted_do_not_integrate",
    accessType: "Closed student/employer platform (no public search API)",
    authRequirement: "Terms restrict automated extraction, copying, or scraping.",
    officialDocsUrl: "https://internshala.com/",
    termsUrl: "https://internshala.com/terms",
    redistributionSummary:
      "Do NOT scrape or copy full descriptions. Use manual link-only attribution reference only.",
    attributionObligations: "Link back to Internshala discovery listing and prefer employer portal.",
    geographicCoverage: "India (manual discovery only).",
    rateLimits: "N/A — automated access strictly prohibited.",
    pricingSummary: "No public API.",
    dataRetentionPolicy: "Do NOT retain scraped descriptions.",
    automationAllowed: false,
    requiresEmployerOptIn: false,
    requiresApiCredentials: false,
    recommendedWorkflow: "Manual link-only reference in /admin/intake.",
  },
] as const;

export const COMPATIBILITY_BY_CATEGORY = new Map(
  SOURCE_COMPATIBILITY_MATRIX.map((entry) => [entry.sourceCategory, entry])
);

export const COMPATIBILITY_BY_PROVIDER = new Map<
  ConnectorProvider,
  SourceCompatibilityEntry
>([
  ["greenhouse", SOURCE_COMPATIBILITY_MATRIX[0]!],
  ["lever", SOURCE_COMPATIBILITY_MATRIX[1]!],
  ["ashby", SOURCE_COMPATIBILITY_MATRIX[2]!],
  ["smartrecruiters", SOURCE_COMPATIBILITY_MATRIX[3]!],
  ["jooble_india", SOURCE_COMPATIBILITY_MATRIX[4]!],
  ["adzuna_india", SOURCE_COMPATIBILITY_MATRIX[5]!],
]);

export const AUTOMATION_CAPABLE_PROVIDERS: readonly ConnectorProvider[] = [
  "greenhouse",
  "lever",
  "ashby",
  "smartrecruiters",
  "jooble_india",
  "adzuna_india",
] as const;

export function isProviderRestrictedCategory(category: SourceCategory | null | undefined): boolean {
  if (!category) return false;
  const entry = COMPATIBILITY_BY_CATEGORY.get(category);
  return entry?.compatibilityClass === "restricted_do_not_integrate";
}
