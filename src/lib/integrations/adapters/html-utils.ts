import type { EmploymentType, WorkMode } from "@/types/domain";

/**
 * Strips raw HTML tags/scripts safely to plain text so untrusted markup from
 * external ATS payloads is never stored or rendered as executable HTML.
 */
export function htmlToPlainText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

export function buildSnippet(plain: string, maxChars = 420): string | null {
  const cleaned = plain.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

export function safeIsoTimestamp(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function mapExternalEmploymentType(
  raw: string | null | undefined
): EmploymentType | null {
  if (!raw) return null;
  const v = raw.toLowerCase();
  if (/\bintern\b|\binternship\b/.test(v)) return "internship";
  if (/\bapprentice\b|\bapprenticeship\b/.test(v)) return "apprenticeship";
  if (/\bgraduate\s+trainee\b|\bget\b|\bmanagement\s+trainee\b/.test(v)) return "graduate_trainee";
  if (/\bcontract\b|\btemp\b|\bfreelance\b|\bconsultant\b/.test(v)) return "contract";
  if (/\bpart[\s-]time\b/.test(v)) return "part_time";
  if (/\bfull[\s-]time\b|\bpermanent\b|\bregular\b|\bfulltime\b/.test(v)) return "full_time";
  return null;
}

export function mapExternalWorkMode(
  raw: string | null | undefined,
  isRemoteFlag?: boolean
): WorkMode | null {
  if (raw) {
    const v = raw.toLowerCase();
    if (/hybrid/.test(v)) return "hybrid";
    if (/remote|wfh|work from home|distributed/.test(v)) return "remote";
    if (/on[\s-]?site|office|in[\s-]?person/.test(v)) return "on_site";
  }
  if (isRemoteFlag === true) return "remote";
  return null;
}

export function isValidBoardToken(token: string | null | undefined): boolean {
  if (!token) return false;
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,79}$/.test(token.trim());
}

export function normalizeSafeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
