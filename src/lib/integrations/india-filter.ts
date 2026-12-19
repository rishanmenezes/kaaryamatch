import type { GeoEligibilityStatus } from "@/types/domain";

export interface IndiaEligibilityResult {
  status: GeoEligibilityStatus;
  reason: string;
  matchedIndianLocations: string[];
  matchedNonIndianSignals: string[];
}

const INDIAN_CITIES_AND_TERMS = [
  "india",
  "pan-india",
  "pan india",
  "all india",
  "bengaluru",
  "bangalore",
  "mumbai",
  "navi mumbai",
  "thane",
  "delhi",
  "new delhi",
  "delhi ncr",
  "ncr",
  "gurugram",
  "gurgaon",
  "noida",
  "greater noida",
  "faridabad",
  "ghaziabad",
  "hyderabad",
  "secunderabad",
  "pune",
  "chennai",
  "kolkata",
  "calcutta",
  "ahmedabad",
  "gandhinagar",
  "surat",
  "vadodara",
  "baroda",
  "rajkot",
  "jaipur",
  "udaipur",
  "jodhpur",
  "kochi",
  "cochin",
  "ernakulam",
  "thiruvananthapuram",
  "trivandrum",
  "kozhikode",
  "calicut",
  "coimbatore",
  "madurai",
  "trichy",
  "tiruchirappalli",
  "salem",
  "chandigarh",
  "mohali",
  "panchkula",
  "indore",
  "bhopal",
  "nagpur",
  "nashik",
  "aurangabad",
  "lucknow",
  "kanpur",
  "varanasi",
  "patna",
  "ranchi",
  "bhubaneswar",
  "cuttack",
  "visakhapatnam",
  "vizag",
  "vijayawada",
  "guntur",
  "mysuru",
  "mysore",
  "mangaluru",
  "mangalore",
  "hubballi",
  "hubli",
  "guwahati",
  "dehradun",
  "shimla",
  "jammu",
  "srinagar",
  "raipur",
  "goa",
  "panaji",
  "jamshedpur",
  "dhanbad",
  "amritsar",
  "ludhiana",
  "jalandhar",
  "agartala",
  "shillong",
  "pondicherry",
  "puducherry",
  "maharashtra",
  "karnataka",
  "tamil nadu",
  "telangana",
  "andhra pradesh",
  "kerala",
  "gujarat",
  "rajasthan",
  "uttar pradesh",
  "madhya pradesh",
  "west bengal",
  "haryana",
  "punjab",
  "bihar",
  "odisha",
  "assam",
  "jharkhand",
  "chhattisgarh",
  "uttarakhand",
  "himachal pradesh",
  "tripura",
  "meghalaya",
  "manipur",
  "mizoram",
  "nagaland",
  "arunachal pradesh",
  "sikkim",
];

// False-positive guard: "Indiana", "Indianapolis", "Indonesia" contain "india" / "in"
const FALSE_POSITIVE_PATTERNS = [
  /\bindiana\b/i,
  /\bindianapolis\b/i,
  /\bindonesia\b/i,
  /\bwest indies\b/i,
  /\bindian ocean\b/i,
];

const NON_INDIA_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "United States", regex: /\b(united states|u\.s\.a\.?|usa|u\.s\.|us only|remote\s*[-–—(]*\s*us)\b/i },
  { label: "US State/City", regex: /\b(new york|nyc|san francisco|bay area|seattle|austin|boston|chicago|los angeles|denver|atlanta|miami|dallas|houston|san jose|palo alto|mountain view|sunnyvale|california|texas|washington,?\s*dc|virginia|massachusetts|colorado|georgia|illinois|florida|indiana|indianapolis)\b/i },
  { label: "United Kingdom", regex: /\b(united kingdom|u\.k\.|uk only|london|manchester|edinburgh|bristol|cambridge,?\s*uk|england|scotland|ireland|dublin)\b/i },
  { label: "Canada", regex: /\b(canada|toronto|vancouver|montreal|ottawa|waterloo|ontario|british columbia)\b/i },
  { label: "Europe", regex: /\b(germany|berlin|munich|france|paris|netherlands|amsterdam|spain|madrid|barcelona|italy|milan|poland|warsaw|krakow|sweden|stockholm|switzerland|zurich|portugal|lisbon|europe|eu only|emea|czechia|prague|romania|bucharest)\b/i },
  { label: "APAC (non-India)", regex: /\b(singapore|japan|tokyo|australia|sydney|melbourne|new zealand|auckland|indonesia|jakarta|malaysia|kuala lumpur|philippines|manila|vietnam|ho chi minh|thailand|bangkok|hong kong|taiwan|taipei|south korea|seoul|china|beijing|shanghai)\b/i },
  { label: "Middle East / Africa / LATAM", regex: /\b(dubai|abu dhabi|uae|united arab emirates|saudi arabia|riyadh|qatar|doha|israel|tel aviv|egypt|cairo|south africa|cape town|lagos|nigeria|kenya|nairobi|brazil|sao paulo|mexico|argentina|colombia|latam|latin america)\b/i },
  { label: "Other Country Restriction", regex: /\b(north america|south america|uk\/eu|us\/canada|us\/ca)\b/i },
];

const AMBIGUOUS_PATTERNS = [
  /\b(remote|anywhere|global|worldwide|distributed|work from anywhere|hybrid|flexible|apac|asia[\s-]pacific)\b/i,
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const INDIAN_TERM_REGEXES = INDIAN_CITIES_AND_TERMS.map((term) => ({
  term,
  regex: new RegExp(`(?<![a-z])${escapeRegex(term)}(?![a-z])`, "i"),
}));

/**
 * Evaluates whether an external job posting is explicitly eligible for
 * candidates in India.
 *
 * Policy:
 * - Accept explicit Indian city/state locations, multi-city India roles,
 *   employer-defined India-wide roles, or remote roles explicitly open to India.
 * - Reject overseas-only listings and country-restricted remote roles.
 * - Quarantine empty, generic "Remote"/"Global"/"APAC", or ambiguous mixed
 *   listings for manual administrator review.
 * - NEVER infers India eligibility merely because an employer has an Indian office.
 */
export function evaluateIndiaEligibility(input: {
  locationStrings: string[];
  countryCode?: string | null;
  remoteEligibleCountries?: string[];
  title?: string | null;
  isRemote?: boolean;
}): IndiaEligibilityResult {
  const combinedRaw = [
    ...input.locationStrings,
    ...(input.remoteEligibleCountries ?? []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const normalizedCountry = input.countryCode?.trim().toUpperCase() || null;

  // Check ISO country code first if unambiguously non-IN and no secondary locations indicate India
  const combinedText = combinedRaw.join(" | ");
  const sanitizedForIndiaCheck = FALSE_POSITIVE_PATTERNS.reduce(
    (acc, re) => acc.replace(re, " "),
    combinedText
  );

  // Also check explicit "Remote - India" / "(India)" hint in title ONLY if location text is missing or generic remote
  const titleHint = input.title?.trim() ?? "";
  const sanitizedTitle = FALSE_POSITIVE_PATTERNS.reduce(
    (acc, re) => acc.replace(re, " "),
    titleHint
  );

  const matchedIndian = new Set<string>();
  if (normalizedCountry === "IN" || normalizedCountry === "IND") {
    matchedIndian.add("ISO:IN");
  }
  for (const { term, regex } of INDIAN_TERM_REGEXES) {
    if (regex.test(sanitizedForIndiaCheck)) {
      matchedIndian.add(term);
    }
  }
  if (
    matchedIndian.size === 0 &&
    (combinedRaw.length === 0 || AMBIGUOUS_PATTERNS.some((p) => p.test(combinedText))) &&
    /\b(remote\s*[-–—(,/]*\s*india|india\s*[-–—),/]*\s*remote|india\s+only|pan[\s-]india)\b/i.test(
      sanitizedTitle
    )
  ) {
    matchedIndian.add("title:india");
  }

  const matchedNonIndia = new Set<string>();
  if (
    normalizedCountry &&
    normalizedCountry !== "IN" &&
    normalizedCountry !== "IND" &&
    /^[A-Z]{2,3}$/.test(normalizedCountry)
  ) {
    matchedNonIndia.add(`ISO:${normalizedCountry}`);
  }
  for (const { label, regex } of NON_INDIA_PATTERNS) {
    if (regex.test(combinedText)) {
      matchedNonIndia.add(label);
    }
  }
  // Check standalone 2-letter US state pattern ", US" / "Remote, US"
  if (/(?:^|[\s,/(|-])US(?:$|[\s,/)|-])/i.test(combinedText) && /\bUS\b/.test(combinedText)) {
    matchedNonIndia.add("US");
  }
  if (/(?:^|[\s,/(|-])UK(?:$|[\s,/)|-])/i.test(combinedText) && /\bUK\b/.test(combinedText)) {
    matchedNonIndia.add("UK");
  }

  const indianList = Array.from(matchedIndian);
  const nonIndiaList = Array.from(matchedNonIndia);

  // Explicit "not open to India" / "outside India" guard
  if (/\b(not\s+(?:available|open|eligible)\s+in\s+india|outside\s+india|excluding\s+india|excl\.?\s+india)\b/i.test(combinedText)) {
    return {
      status: "rejected_non_india",
      reason: "Posting explicitly excludes candidates in India.",
      matchedIndianLocations: indianList,
      matchedNonIndianSignals: nonIndiaList.length > 0 ? nonIndiaList : ["excludes India"],
    };
  }

  // Case 1: Explicitly matches India AND no conflicting non-India country
  if (indianList.length > 0 && nonIndiaList.length === 0) {
    return {
      status: "eligible_india",
      reason: `Matched India eligibility signal(s): ${indianList.slice(0, 4).join(", ")}.`,
      matchedIndianLocations: indianList,
      matchedNonIndianSignals: [],
    };
  }

  // Case 2: Mixed India + overseas locations (e.g., "Bengaluru; San Francisco" or "India / UK")
  if (indianList.length > 0 && nonIndiaList.length > 0) {
    // Multi-location list containing an explicit Indian city/office (and NOT a contradictory country-only restriction)
    const hasCountryOnlyRestriction = /\b(us only|uk only|eu only|canada only|must be located in (?:the )?(?:us|usa|uk|canada|europe))\b/i.test(
      combinedText
    );
    if (hasCountryOnlyRestriction) {
      return {
        status: "ambiguous_review",
        reason: `Mentions India (${indianList.slice(0, 2).join(", ")}) alongside country-specific restriction (${nonIndiaList.slice(0, 2).join(", ")}); quarantined for review.`,
        matchedIndianLocations: indianList,
        matchedNonIndianSignals: nonIndiaList,
      };
    }

    // If explicitly multi-office with Indian office present, accept as eligible India
    if (combinedRaw.length > 1 || /[;|/]/.test(combinedText)) {
      return {
        status: "eligible_india",
        reason: `Multi-location posting explicitly includes India (${indianList.slice(0, 3).join(", ")}) alongside other offices (${nonIndiaList.slice(0, 2).join(", ")}).`,
        matchedIndianLocations: indianList,
        matchedNonIndianSignals: nonIndiaList,
      };
    }

    return {
      status: "ambiguous_review",
      reason: `Mixed location text (${indianList.slice(0, 2).join(", ")} / ${nonIndiaList.slice(0, 2).join(", ")}); verify India eligibility manually.`,
      matchedIndianLocations: indianList,
      matchedNonIndianSignals: nonIndiaList,
    };
  }

  // Case 3: Overseas-only (explicit non-India signals, zero India signals)
  if (nonIndiaList.length > 0 && indianList.length === 0) {
    return {
      status: "rejected_non_india",
      reason: `Overseas-only location detected (${nonIndiaList.slice(0, 3).join(", ")}) with no India eligibility.`,
      matchedIndianLocations: [],
      matchedNonIndianSignals: nonIndiaList,
    };
  }

  // Case 4: Empty or generic "Remote" / "Global" / "APAC" / unrecognized text
  if (combinedRaw.length === 0) {
    return {
      status: "ambiguous_review",
      reason: "No location disclosed; quarantined for manual India-eligibility check.",
      matchedIndianLocations: [],
      matchedNonIndianSignals: [],
    };
  }

  return {
    status: "ambiguous_review",
    reason: `Location "${combinedText.slice(0, 80)}" does not explicitly confirm India eligibility; quarantined for review.`,
    matchedIndianLocations: [],
    matchedNonIndianSignals: [],
  };
}
