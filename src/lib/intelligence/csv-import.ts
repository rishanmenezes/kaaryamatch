import { EMPLOYMENT_TYPES, WORK_MODES } from "@/lib/filters";
import { isSafeExternalUrl } from "@/lib/utils";
import {
  findPotentialDuplicates,
  normalizeUrlForComparison,
  type DuplicateCandidateSourceRecord,
} from "@/lib/duplicate-detection";
import type {
  DuplicateMatchCandidate,
  EmploymentType,
  WorkMode,
} from "@/types/domain";

export const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MB safety cap
export const MAX_CSV_ROWS = 1000;

export const CANONICAL_CSV_FIELDS = [
  { key: "title", label: "Job title", required: true },
  { key: "companyName", label: "Company name", required: true },
  { key: "sourceUrl", label: "Source URL", required: false },
  { key: "officialApplicationUrl", label: "Official apply URL", required: false },
  { key: "externalJobId", label: "Requisition / External ID", required: false },
  { key: "employmentType", label: "Employment type", required: false },
  { key: "workMode", label: "Work mode", required: false },
  { key: "locationText", label: "Location(s)", required: false },
  { key: "rawDescription", label: "Job description", required: false },
  { key: "adminNotes", label: "Admin notes", required: false },
] as const;

export type CanonicalCsvFieldKey = (typeof CANONICAL_CSV_FIELDS)[number]["key"];
export type CsvColumnMapping = Partial<Record<CanonicalCsvFieldKey, string>>;

/**
 * Guards against CSV/spreadsheet formula injection (DDE / Excel CWE-1236) by
 * neutralizing cells starting with formula trigger characters.
 */
export function neutralizeCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * RFC 4180 compliant CSV parser handling quoted fields, escaped quotes,
 * embedded newlines, and UTF-8 BOM without executing any formulas or HTML.
 */
export function parseCsvText(
  csvText: string,
  options?: { maxRows?: number }
): { headers: string[]; rows: Array<{ rowNumber: number; data: Record<string, string> }>; truncated: boolean } {
  const maxRows = options?.maxRows ?? MAX_CSV_ROWS;
  const text = csvText.replace(/^\uFEFF/, "");

  const allRecords: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) {
        allRecords.push(row);
        if (allRecords.length > maxRows + 1) break;
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) {
      allRecords.push(row);
    }
  }

  if (allRecords.length === 0) {
    return { headers: [], rows: [], truncated: false };
  }

  const rawHeaders = allRecords[0] ?? [];
  const headers = rawHeaders.map((h, idx) =>
    (h || `column_${idx + 1}`).replace(/^[=+\-@\t\r]+/, "").trim() || `column_${idx + 1}`
  );
  const dataRecords = allRecords.slice(1);
  const truncated = dataRecords.length > maxRows;
  const bounded = dataRecords.slice(0, maxRows);

  const rows = bounded.map((cells, i) => {
    const record: Record<string, string> = {};
    for (let col = 0; col < headers.length; col++) {
      const headerKey = headers[col];
      if (!headerKey) continue;
      record[headerKey] = cells[col] ?? "";
    }
    return { rowNumber: i + 2, data: record };
  });

  return { headers, rows, truncated };
}

/**
 * Best-effort auto-mapping from CSV header names to canonical job fields.
 */
export function inferCsvColumnMapping(headers: string[]): CsvColumnMapping {
  const mapping: CsvColumnMapping = {};

  const matchers: Array<[CanonicalCsvFieldKey, RegExp]> = [
    ["title", /^(job[_\s]?title|title|role|position|opening)$/i],
    ["companyName", /^(company[_\s]?name|company|employer|organization|org)$/i],
    ["officialApplicationUrl", /^(official[_\s]?app(lication)?[_\s]?url|apply[_\s]?url|application[_\s]?url|careers[_\s]?url)$/i],
    ["sourceUrl", /^(source[_\s]?url|listing[_\s]?url|url|link|job[_\s]?url)$/i],
    ["externalJobId", /^(external[_\s]?job[_\s]?id|req(uisition)?[_\s]?id|job[_\s]?id|ref[_\s]?id)$/i],
    ["employmentType", /^(employment[_\s]?type|job[_\s]?type|type)$/i],
    ["workMode", /^(work[_\s]?mode|work[_\s]?arrangement|mode|remote)$/i],
    ["locationText", /^(location(s)?|city|cities|place)$/i],
    ["rawDescription", /^(job[_\s]?description|description|jd|details|summary)$/i],
    ["adminNotes", /^(notes?|admin[_\s]?notes|comments?)$/i],
  ];

  for (const [fieldKey, regex] of matchers) {
    const found = headers.find((h) => regex.test(h.trim()));
    if (found) mapping[fieldKey] = found;
  }

  return mapping;
}

function normalizeEmploymentType(raw: string): EmploymentType | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s\-]+/g, "_");
  if ((EMPLOYMENT_TYPES as readonly string[]).includes(cleaned)) {
    return cleaned as EmploymentType;
  }
  if (cleaned.includes("intern")) return "internship";
  if (cleaned.includes("walk")) return "walk_in";
  if (cleaned.includes("off_campus")) return "off_campus";
  if (cleaned.includes("campus")) return "campus_drive";
  if (cleaned.includes("apprentice")) return "apprenticeship";
  if (cleaned.includes("trainee")) return "graduate_trainee";
  if (cleaned.includes("gov") || cleaned.includes("psu")) return "government";
  if (cleaned.includes("contract")) return "contract";
  if (cleaned.includes("part")) return "part_time";
  if (cleaned.includes("full")) return "full_time";
  return null;
}

function normalizeWorkMode(raw: string): WorkMode | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s\-]+/g, "_");
  if ((WORK_MODES as readonly string[]).includes(cleaned)) {
    return cleaned as WorkMode;
  }
  if (cleaned.includes("remote") || cleaned.includes("wfh")) return "remote";
  if (cleaned.includes("hybrid")) return "hybrid";
  if (cleaned.includes("site") || cleaned.includes("office")) return "on_site";
  return null;
}

export interface ValidatedCsvImportRow {
  rowNumber: number;
  rawData: Record<string, string>;
  mappedData: {
    title: string;
    companyName: string;
    matchedCompanyId: string | null;
    sourceUrl: string | null;
    officialApplicationUrl: string | null;
    externalJobId: string | null;
    employmentType: EmploymentType | null;
    workMode: WorkMode | null;
    locationText: string | null;
    rawDescription: string;
    adminNotes: string | null;
  };
  validationErrors: string[];
  duplicateMatches: DuplicateMatchCandidate[];
  unknownCompany: boolean;
  hasFormulaRisk: boolean;
}

export interface CsvImportValidationSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  unknownCompanyRows: number;
  formulaNeutralizedRows: number;
  rows: ValidatedCsvImportRow[];
}

export function validateCsvImportRows(
  parsedRows: Array<{ rowNumber: number; data: Record<string, string> }>,
  mapping: CsvColumnMapping,
  companies: Array<{ id: string; name: string }>,
  existingDuplicates: DuplicateCandidateSourceRecord[]
): CsvImportValidationSummary {
  const companyMap = new Map<string, string>();
  for (const c of companies) {
    companyMap.set(c.name.trim().toLowerCase(), c.id);
  }

  let validRows = 0;
  let invalidRows = 0;
  let duplicateRows = 0;
  let unknownCompanyRows = 0;
  let formulaNeutralizedRows = 0;

  const seenInBatch = new Map<string, number>();
  const seenUrlsInBatch = new Map<string, number>();

  const rows: ValidatedCsvImportRow[] = parsedRows.map(({ rowNumber, data }) => {
    const get = (key: CanonicalCsvFieldKey): string => {
      const col = mapping[key];
      return col ? (data[col] ?? "").trim() : "";
    };

    const errors: string[] = [];
    const rawValues = Object.values(data);
    const hasFormulaRisk = rawValues.some((v) => /^[=+\-@\t\r]/.test(v));
    if (hasFormulaRisk) formulaNeutralizedRows += 1;

    // Preserve raw values in DB (never corrupt titles/names with leading quotes);
    // neutralize formulas strictly on CSV export via neutralizeCsvCell().
    const title = get("title");
    const rawCompanyName = get("companyName");
    const companyName = rawCompanyName;
    const rawSourceUrl = get("sourceUrl");
    const rawApplyUrl = get("officialApplicationUrl");
    const externalJobId = get("externalJobId") || null;
    const rawEmpType = get("employmentType");
    const rawWorkMode = get("workMode");
    const locationText = get("locationText") || null;
    const rawDescription = get("rawDescription").slice(0, 20000);
    const adminNotes = get("adminNotes") || null;

    if (!title || title.length < 3) {
      errors.push("Job title is required (minimum 3 characters).");
    }
    if (!companyName || companyName.length < 2) {
      errors.push("Company name is required.");
    }

    let sourceUrl: string | null = null;
    if (rawSourceUrl) {
      if (isSafeExternalUrl(rawSourceUrl)) {
        sourceUrl = rawSourceUrl;
      } else {
        errors.push("Source URL must be a valid https:// or http:// URL.");
      }
    }

    let officialApplicationUrl: string | null = null;
    if (rawApplyUrl) {
      if (isSafeExternalUrl(rawApplyUrl)) {
        officialApplicationUrl = rawApplyUrl;
      } else {
        errors.push("Official application URL must be a valid https:// or http:// URL.");
      }
    }

    const employmentType = rawEmpType ? normalizeEmploymentType(rawEmpType) : null;
    if (rawEmpType && !employmentType) {
      errors.push(`Unrecognized employment type: "${rawEmpType}".`);
    }

    const workMode = rawWorkMode ? normalizeWorkMode(rawWorkMode) : null;
    if (rawWorkMode && !workMode) {
      errors.push(`Unrecognized work mode: "${rawWorkMode}".`);
    }

    const matchedCompanyId = rawCompanyName
      ? companyMap.get(rawCompanyName.toLowerCase()) ?? null
      : null;
    const unknownCompany = Boolean(companyName && !matchedCompanyId);

    // Cross-database duplicates
    const dupMatches: DuplicateMatchCandidate[] =
      title.length >= 3
        ? findPotentialDuplicates(
            {
              companyId: matchedCompanyId,
              companyName,
              title,
              employmentType,
              descriptionText: rawDescription || null,
              externalJobId,
              sourceUrl,
              applicationUrl: officialApplicationUrl,
            },
            existingDuplicates
          )
        : [];

    // Within-batch duplicate check (scoped to company + req ID or normalized URLs)
    const normalizedRowUrls = [
      normalizeUrlForComparison(sourceUrl),
      normalizeUrlForComparison(officialApplicationUrl),
    ].filter((u): u is string => Boolean(u));
    const urlDupRow = normalizedRowUrls
      .map((u) => seenUrlsInBatch.get(u))
      .find((r): r is number => r !== undefined);

    const batchKey =
      externalJobId && companyName
        ? `req:${companyName.toLowerCase()}::${externalJobId.toLowerCase()}`
        : externalJobId
          ? `req::${externalJobId.toLowerCase()}`
          : companyName && title
            ? `ct:${companyName.toLowerCase()}::${title.toLowerCase()}`
            : null;
    if (batchKey && seenInBatch.has(batchKey)) {
      const priorRow = seenInBatch.get(batchKey)!;
      dupMatches.push({
        opportunityId: `batch-row-${priorRow}`,
        title,
        companyId: matchedCompanyId ?? "",
        companyName,
        status: "draft",
        confidence: "high",
        score: 90,
        signals: [externalJobId ? "requisition_id" : "company_title"],
        reasons: [`Duplicate within this CSV upload (matches row ${priorRow})`],
      });
    } else if (urlDupRow !== undefined) {
      dupMatches.push({
        opportunityId: `batch-row-${urlDupRow}`,
        title,
        companyId: matchedCompanyId ?? "",
        companyName,
        status: "draft",
        confidence: "high",
        score: 88,
        signals: ["url"],
        reasons: [`Duplicate URL within this CSV upload (matches row ${urlDupRow})`],
      });
    }
    if (batchKey && !seenInBatch.has(batchKey)) {
      seenInBatch.set(batchKey, rowNumber);
    }
    for (const u of normalizedRowUrls) {
      if (!seenUrlsInBatch.has(u)) seenUrlsInBatch.set(u, rowNumber);
    }

    if (errors.length === 0) validRows += 1;
    else invalidRows += 1;

    if (dupMatches.length > 0) duplicateRows += 1;
    if (unknownCompany) unknownCompanyRows += 1;

    return {
      rowNumber,
      rawData: data,
      mappedData: {
        title,
        companyName,
        matchedCompanyId,
        sourceUrl,
        officialApplicationUrl,
        externalJobId,
        employmentType,
        workMode,
        locationText,
        rawDescription,
        adminNotes,
      },
      validationErrors: errors,
      duplicateMatches: dupMatches,
      unknownCompany,
      hasFormulaRisk,
    };
  });

  return {
    totalRows: rows.length,
    validRows,
    invalidRows,
    duplicateRows,
    unknownCompanyRows,
    formulaNeutralizedRows,
    rows,
  };
}

/**
 * Generates a formula-safe CSV validation/error report ready for download.
 */
export function buildCsvValidationReport(rows: ValidatedCsvImportRow[]): string {
  const header = [
    "row_number",
    "status",
    "title",
    "company_name",
    "unknown_company",
    "duplicate_count",
    "duplicate_reasons",
    "validation_errors",
  ].join(",");

  const lines = rows.map((r) => {
    const status =
      r.validationErrors.length > 0
        ? "INVALID"
        : r.duplicateMatches.length > 0
          ? "DUPLICATE_WARNING"
          : r.unknownCompany
            ? "UNKNOWN_COMPANY"
            : "VALID_FOR_INTAKE";
    const dupReasons = r.duplicateMatches
      .flatMap((m) => m.reasons)
      .slice(0, 4)
      .join(" | ");
    const errs = r.validationErrors.join(" | ");

    return [
      neutralizeCsvCell(r.rowNumber),
      neutralizeCsvCell(status),
      neutralizeCsvCell(r.mappedData.title),
      neutralizeCsvCell(r.mappedData.companyName),
      neutralizeCsvCell(r.unknownCompany ? "yes" : "no"),
      neutralizeCsvCell(r.duplicateMatches.length),
      neutralizeCsvCell(dupReasons),
      neutralizeCsvCell(errs),
    ].join(",");
  });

  return [header, ...lines].join("\r\n");
}
