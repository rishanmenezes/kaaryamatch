import { z } from "zod";
import { isSafeExternalUrl } from "@/lib/utils";
import { EMPLOYMENT_TYPES, EXPERIENCE_BANDS, WORK_MODES } from "@/lib/filters";
import {
  SOURCE_CATEGORIES,
  SOURCE_REDISTRIBUTION_STATUSES,
} from "@/lib/intelligence/source-governance";

const safeOptionalUrl = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || isSafeExternalUrl(val), {
    message: "Enter a full URL starting with https:// or http:// (or leave blank).",
  });

const safeRequiredUrl = z
  .string()
  .trim()
  .min(1, "URL is required")
  .refine((val) => isSafeExternalUrl(val), {
    message: "URL must start with https:// or http://",
  });

const slugSchema = z
  .string()
  .trim()
  .min(2, "Slug must be at least 2 characters")
  .max(140)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may only contain lowercase letters, numbers, and single hyphens"
  );

const optionalUuid = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, {
    message: "Invalid identifier format",
  });

const MAX_INT4 = 2_147_483_647;

function isValidIsoOrCalendarDate(value: string): boolean {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]);
    const d = Number(dateOnly[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }
  const tsPrefix = /^(\d{4})-(\d{2})-(\d{2})T/.exec(value);
  if (tsPrefix) {
    const y = Number(tsPrefix[1]);
    const m = Number(tsPrefix[2]);
    const d = Number(tsPrefix[3]);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (
      check.getUTCFullYear() !== y ||
      check.getUTCMonth() !== m - 1 ||
      check.getUTCDate() !== d
    ) {
      return false;
    }
  }
  return Number.isFinite(Date.parse(value));
}

const optionalIsoDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isValidIsoOrCalendarDate(v), {
    message: "Enter a valid calendar date",
  });

const optionalNullableInt = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    const n = typeof val === "number" ? val : Number(val);
    return Number.isFinite(n) ? Math.round(n) : Number.NaN;
  })
  .refine((val) => val === null || (Number.isInteger(val) && val >= 0 && val <= MAX_INT4), {
    message: "Must be a non-negative whole number within supported range",
  });

const optionalNullableFloat = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    const n = typeof val === "number" ? val : Number(val);
    return Number.isFinite(n) ? n : Number.NaN;
  })
  .refine((val) => val === null || (val >= 0 && val <= 100), {
    message: "Must be between 0 and 100",
  });

export const adminLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid administrator email address"),
  password: z.string().min(1, "Password is required").max(256),
});

export const adminTotpVerifySchema = z.object({
  factorId: z.string().uuid("Invalid authenticator factor."),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
});

export const adminSetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(12, "Use at least 12 characters for your administrator password.")
      .max(256),
    confirmPassword: z.string(),
    code: z.string().trim().optional(),
    accessToken: z.string().trim().optional(),
    refreshToken: z.string().trim().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  })
  .refine(
    (data) =>
      Boolean(data.code) || (Boolean(data.accessToken) && Boolean(data.refreshToken)),
    {
      path: ["code"],
      message:
        "A valid one-time invitation or recovery link is required to set a password.",
    }
  );

const safeOptionalLogoUrl = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) =>
      val === null ||
      isSafeExternalUrl(val) ||
      /^\/company-logos\/[a-z0-9-]+\.(?:png|svg|webp|jpe?g)$/i.test(val),
    {
      message:
        "Enter a full URL starting with https:// or http://, or a /company-logos/<file>.png path.",
    }
  );

export const companyFormSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, "Company name is required").max(160),
  slug: slugSchema,
  sector: z.enum(["private", "public_sector", "government", "non_profit"]),
  industry: z.string().trim().min(2, "Industry is required").max(120),
  description: z.string().trim().max(2000).default(""),
  headquartersCity: z.string().trim().min(2, "HQ city is required").max(100),
  headquartersState: z.string().trim().min(2, "HQ state is required").max(100),
  companySizeLabel: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  logoUrl: safeOptionalLogoUrl,
  websiteUrl: safeOptionalUrl,
  careersUrl: safeOptionalUrl,
  isVerified: z.boolean().default(false),
  locationIds: z.array(z.string().uuid()).default([]),
});

export type CompanyFormInput = z.infer<typeof companyFormSchema>;

export const opportunityStatusEnum = z.enum([
  "draft",
  "published",
  "closing_soon",
  "closed",
  "expired",
  "archived",
]);

export const compensationKindEnum = z.enum([
  "salary_range",
  "stipend_range",
  "pay_scale",
  "unpaid",
  "undisclosed",
]);

export const compensationPeriodEnum = z.enum(["annual", "monthly", "hourly"]);

export const opportunityFormSchema = z
  .object({
    id: z.string().uuid().optional().nullable(),
    companyId: z.string().uuid("Select a company"),
    categoryId: optionalUuid,
    title: z.string().trim().min(3, "Job title is required").max(200),
    slug: slugSchema,
    summary: z.string().trim().min(10, "Provide a concise summary (min 10 chars)").max(600),
    descriptionParagraphs: z.array(z.string().trim().min(1)).default([]),
    responsibilities: z.array(z.string().trim().min(1)).default([]),
    requiredSkillIds: z.array(z.string().uuid()).default([]),
    preferredSkillIds: z.array(z.string().uuid()).default([]),
    education: z.array(z.string().trim().min(1)).default([]),
    acceptedBranches: z.array(z.string().trim().min(1)).default([]),
    graduationBatches: z
      .array(z.number().int().min(2015).max(2035))
      .default([]),
    academicRequirements: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    backlogPolicy: z
      .string()
      .trim()
      .max(300)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    eligibilityNotes: z.array(z.string().trim().min(1)).default([]),
    experienceBand: z.enum(EXPERIENCE_BANDS),
    minExperienceYears: optionalNullableFloat,
    maxExperienceYears: optionalNullableFloat,
    compensationKind: compensationKindEnum,
    compensationMin: optionalNullableInt,
    compensationMax: optionalNullableInt,
    fixedPayInr: optionalNullableInt,
    variablePayInr: optionalNullableInt,
    compensationPeriod: compensationPeriodEnum.optional().nullable(),
    compensationNotes: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    locationIds: z.array(z.string().uuid()).min(1, "Select at least one location"),
    workMode: z.enum(WORK_MODES),
    employmentType: z.enum(EMPLOYMENT_TYPES),
    status: opportunityStatusEnum.default("draft"),
    applicationDeadline: optionalIsoDateString,
    originalPostedAt: optionalIsoDateString,
    applicationInstructions: z.array(z.string().trim().min(1)).default([]),
    officialApplicationUrl: safeOptionalUrl,
    vacancyCount: z
      .union([z.string(), z.number(), z.null(), z.undefined()])
      .optional()
      .transform((val) => {
        if (val === null || val === undefined || val === "") return null;
        const n = typeof val === "number" ? val : Number(val);
        return Number.isFinite(n) ? Math.round(n) : Number.NaN;
      })
      .refine((val) => val === null || (Number.isInteger(val) && val > 0 && val <= MAX_INT4), {
        message: "Vacancy count must be a positive whole number or left blank",
      }),
    needsReverification: z.boolean().default(false),
    verificationIntervalDays: z
      .union([z.string(), z.number(), z.null(), z.undefined()])
      .optional()
      .transform((val) => {
        if (val === null || val === undefined || val === "") return 7;
        const n = typeof val === "number" ? val : Number(val);
        return Number.isFinite(n) ? Math.min(365, Math.max(1, Math.round(n))) : 7;
      }),
    sourceUpdatedAt: optionalIsoDateString,
    requiresCorrection: z.boolean().default(false),
    destinationInaccessible: z.boolean().default(false),
    verificationNotes: z
      .string()
      .trim()
      .max(1000)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    // Optional initial source reference attached on creation
    initialSourceId: optionalUuid,
    initialSourceUrl: safeOptionalUrl,
    initialExternalJobId: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    statusChangeReason: z
      .string()
      .trim()
      .max(400)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((data, ctx) => {
    if (
      data.minExperienceYears !== null &&
      data.maxExperienceYears !== null &&
      data.minExperienceYears > data.maxExperienceYears
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxExperienceYears"],
        message: "Max experience cannot be less than min experience",
      });
    }

    if (
      data.compensationMin !== null &&
      data.compensationMax !== null &&
      data.compensationMin > data.compensationMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["compensationMax"],
        message: "Max compensation cannot be less than min compensation",
      });
    }

    if (
      (data.compensationKind === "salary_range" ||
        data.compensationKind === "stipend_range" ||
        data.compensationKind === "pay_scale") &&
      (data.compensationMin !== null || data.compensationMax !== null) &&
      !data.compensationPeriod
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["compensationPeriod"],
        message: "Select annual, monthly, or hourly period for compensation amounts",
      });
    }

    if (
      (data.compensationKind === "unpaid" ||
        data.compensationKind === "undisclosed") &&
      (data.compensationMin !== null ||
        data.compensationMax !== null ||
        data.fixedPayInr !== null ||
        data.variablePayInr !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["compensationMin"],
        message: "Leave compensation amounts blank when unpaid or undisclosed",
      });
    }
  });

export type OpportunityFormInput = z.infer<typeof opportunityFormSchema>;

export const sourceReferenceSchema = z.object({
  opportunityId: z.string().uuid(),
  sourceId: z.string().uuid("Select a source platform"),
  externalJobId: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sourceUrl: safeRequiredUrl,
  applicationUrl: safeRequiredUrl,
  isPrimary: z.boolean().default(false),
  sourcePostedAt: optionalIsoDateString,
  notes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const jobSourceFormSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, "Source name is required").max(120),
  slug: slugSchema,
  accessMethod: z.enum([
    "public_api",
    "authorized_feed",
    "licensed_provider",
    "employer_integration",
    "manual_curation",
  ]),
  sourceCategory: z.enum(SOURCE_CATEGORIES as unknown as [string, ...string[]]).default("other_permitted"),
  redistributionStatus: z
    .enum(SOURCE_REDISTRIBUTION_STATUSES as unknown as [string, ...string[]])
    .default("permission_required"),
  websiteUrl: safeRequiredUrl,
  attributionLabel: z.string().trim().min(2, "Attribution label is required").max(120),
  termsReferenceUrl: safeOptionalUrl,
  adminNotes: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  isActive: z.boolean().default(true),
});

export const intakeRecordFormSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  title: z
    .string()
    .trim()
    .max(200, "Job title must be 200 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  companyId: z
    .string()
    .uuid("Select a valid company or leave blank.")
    .nullable()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v : null)),
  proposedCompanyName: z
    .string()
    .trim()
    .max(160, "Employer name must be 160 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sourceId: z
    .string()
    .uuid("Select a valid discovery source.")
    .nullable()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v : null)),
  sourceUrl: safeOptionalUrl,
  officialApplicationUrl: safeOptionalUrl,
  externalJobId: z
    .string()
    .trim()
    .max(120, "Requisition / External ID must be 120 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  employmentType: z
    .enum(EMPLOYMENT_TYPES)
    .nullable()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v : null)),
  workMode: z
    .enum(WORK_MODES)
    .nullable()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v : null)),
  locationText: z
    .string()
    .trim()
    .max(600, "Location notes must be 600 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  locationIds: z.array(z.string().uuid("One or more selected locations are invalid.")).default([]),
  rawDescription: z
    .string()
    .max(60000, "Job description must be 60,000 characters or fewer.")
    .default(""),
  adminNotes: z
    .string()
    .trim()
    .max(2000, "Private administrator notes must be 2,000 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const duplicateDecisionSchema = z.object({
  intakeRecordId: z.string().uuid(),
  decision: z.enum(["attach_source", "keep_separate", "mark_unrelated"]),
  targetOpportunityId: z.string().uuid().optional().nullable(),
  reason: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const verificationUpdateSchema = z.object({
  opportunityId: z.string().uuid(),
  needsReverification: z.boolean(),
  requiresCorrection: z.boolean().optional(),
  destinationInaccessible: z.boolean().optional(),
  verificationIntervalDays: z.number().int().min(1).max(365).optional(),
  sourceUpdatedAt: optionalIsoDateString,
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export function splitLines(input: string): string[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function splitCommaValues(input: string): string[] {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const sourceIntegrationConfigSchema = z
  .object({
    id: z.string().uuid().optional().nullable(),
    sourceId: z.string().uuid("Select a discovery source"),
    companyId: z
      .string()
      .uuid()
      .nullable()
      .optional()
      .or(z.literal(""))
      .transform((v) => (v && v.length > 0 ? v : null)),
    provider: z.enum([
      "greenhouse",
      "lever",
      "ashby",
      "smartrecruiters",
      "jooble_india",
      "adzuna_india",
      "manual_only",
    ]),
    displayLabel: z.string().trim().min(2, "Display label is required").max(140),
    boardIdentifier: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    regionVariant: z.enum(["global", "eu", "in"]).default("global"),
    publicBoardUrl: safeOptionalUrl,
    authorizationMethod: z
      .string()
      .trim()
      .max(240)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    authorizationStatus: z
      .enum([
        "not_required",
        "authorized",
        "awaiting_authorization",
        "awaiting_credentials",
        "restricted",
      ])
      .default("awaiting_authorization"),
    confirmAuthorization: z.boolean().default(false),
    termsUrl: safeOptionalUrl,
    retainRawPayload: z.boolean().default(false),
    allowFullDescription: z.boolean().default(false),
    syncIntervalMinutes: z
      .union([z.number(), z.string()])
      .transform((val) => {
        const n = typeof val === "number" ? val : Number(val);
        return Number.isFinite(n) ? Math.min(10080, Math.max(60, Math.round(n))) : 360;
      })
      .default(360),
    maxPagesPerRun: z
      .union([z.number(), z.string()])
      .transform((val) => {
        const n = typeof val === "number" ? val : Number(val);
        return Number.isFinite(n) ? Math.min(20, Math.max(1, Math.round(n))) : 5;
      })
      .default(5),
    isActive: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const isAts =
      data.provider === "greenhouse" ||
      data.provider === "lever" ||
      data.provider === "ashby" ||
      data.provider === "smartrecruiters";

    if (isAts && !data.boardIdentifier) {
      ctx.addIssue({
        code: "custom",
        path: ["boardIdentifier"],
        message: "Board identifier / slug is required for ATS connectors",
      });
    }

    if (
      isAts &&
      data.boardIdentifier &&
      (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,79}$/.test(data.boardIdentifier) ||
        data.boardIdentifier.includes(".."))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["boardIdentifier"],
        message: "Board identifier may only contain letters, numbers, dots, underscores, or hyphens",
      });
    }

    if (data.isActive && data.provider === "manual_only") {
      ctx.addIssue({
        code: "custom",
        path: ["isActive"],
        message: "Manual-only entries cannot be enabled for automated sync",
      });
    }

    if (data.isActive && !data.confirmAuthorization) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmAuthorization"],
        message: "Explicit administrator confirmation is required before enabling synchronization",
      });
    }
  });
