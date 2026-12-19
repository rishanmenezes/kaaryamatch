import { z } from "zod";
import { EMPLOYMENT_TYPES, EXPERIENCE_FILTER_OPTIONS, WORK_MODES } from "@/lib/filters";

export const ALERT_FREQUENCIES = ["immediate", "daily", "weekly"] as const;
export type AlertFrequency = (typeof ALERT_FREQUENCIES)[number];

export const ALERT_STATUSES = [
  "pending_verification",
  "active",
  "paused",
  "unsubscribed",
  "bounced",
] as const;
export type AlertSubscriptionStatus = (typeof ALERT_STATUSES)[number];

export const CONSENT_VERSION = "dpdp-2023-v1";

/**
 * Public alert filter criteria ONLY.
 * Strictly forbids private candidate profile attributes (college, CGPA/percentage,
 * backlogs, or resume text).
 */
export const alertCriteriaSchema = z
  .object({
    keywords: z.string().trim().max(160).default(""),
    companyNames: z.array(z.string().trim().min(1).max(120)).max(15).default([]),
    companyIds: z.array(z.string().uuid()).max(25).default([]),
    locationSlugs: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
    states: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
    experience: z.union([z.enum(EXPERIENCE_FILTER_OPTIONS), z.literal("")]).default(""),
    employmentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).max(10).default([]),
    workModes: z.array(z.enum(WORK_MODES)).max(3).default([]),
    skills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
    categories: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  })
  .strict();

export type AlertCriteria = z.infer<typeof alertCriteriaSchema>;

export const alertSubscribeSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(254),
  frequency: z.enum(ALERT_FREQUENCIES).default("daily"),
  criteria: alertCriteriaSchema.default({
    keywords: "",
    companyNames: [],
    companyIds: [],
    locationSlugs: [],
    states: [],
    experience: "",
    employmentTypes: [],
    workModes: [],
    skills: [],
    categories: [],
  }),
  notifyImmediate: z.boolean().default(false),
  notifyDaily: z.boolean().default(true),
  notifyWeekly: z.boolean().default(false),
  notifyDeadlines: z.boolean().default(true),
  notifyCompanyAlerts: z.boolean().default(false),
  followedCompanyIds: z.array(z.string().uuid()).max(25).default([]),
  // Explicit, unbundled affirmative opt-in required (DPDP Act 2023 Sec 6)
  consentAccepted: z.literal(true, {
    error: "Please explicitly confirm your consent to receive optional email alerts.",
  }),
});

export type AlertSubscribeInput = z.infer<typeof alertSubscribeSchema>;

export const alertResendSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const alertTokenSchema = z.object({
  token: z.string().trim().min(20).max(200),
});

export const alertManageUpdateSchema = z.object({
  token: z.string().trim().min(20).max(200),
  action: z.enum(["update", "pause", "resume", "unsubscribe"]).default("update"),
  frequency: z.enum(ALERT_FREQUENCIES).optional(),
  criteria: alertCriteriaSchema.optional(),
  notifyImmediate: z.boolean().optional(),
  notifyDaily: z.boolean().optional(),
  notifyWeekly: z.boolean().optional(),
  notifyDeadlines: z.boolean().optional(),
  notifyCompanyAlerts: z.boolean().optional(),
  followedCompanyIds: z.array(z.string().uuid()).max(25).optional(),
});

export type AlertManageUpdateInput = z.infer<typeof alertManageUpdateSchema>;

export const adminTestEmailSchema = z.object({
  confirmSelfSend: z.literal(true, {
    error: "Please confirm sending a diagnostic email to your signed-in admin address.",
  }),
});

export function summarizeAlertCriteria(criteria: AlertCriteria): string[] {
  const lines: string[] = [];
  if (criteria.keywords) lines.push(`Keywords: ${criteria.keywords}`);
  if (criteria.companyNames.length > 0) {
    lines.push(`Companies: ${criteria.companyNames.join(", ")}`);
  }
  if (criteria.locationSlugs.length > 0) {
    lines.push(`Locations: ${criteria.locationSlugs.join(", ")}`);
  }
  if (criteria.states.length > 0) {
    lines.push(`States: ${criteria.states.join(", ")}`);
  }
  if (criteria.experience) {
    lines.push(`Experience: ${criteria.experience.replaceAll("_", " ")}`);
  }
  if (criteria.employmentTypes.length > 0) {
    lines.push(`Types: ${criteria.employmentTypes.map((t) => t.replaceAll("_", " ")).join(", ")}`);
  }
  if (criteria.workModes.length > 0) {
    lines.push(`Work mode: ${criteria.workModes.map((m) => m.replaceAll("_", "-")).join(", ")}`);
  }
  if (criteria.skills.length > 0) {
    lines.push(`Skills: ${criteria.skills.join(", ")}`);
  }
  if (criteria.categories.length > 0) {
    lines.push(`Categories: ${criteria.categories.join(", ")}`);
  }
  return lines;
}

export function createEmptyAlertCriteria(): AlertCriteria {
  return {
    keywords: "",
    companyNames: [],
    companyIds: [],
    locationSlugs: [],
    states: [],
    experience: "",
    employmentTypes: [],
    workModes: [],
    skills: [],
    categories: [],
  };
}
