import type {
  AdminOpportunityListItem,
  OpportunityStatus,
} from "@/types/domain";

export const DEFAULT_VERIFICATION_INTERVAL_DAYS = 7;

export const VERIFICATION_INTERVAL_OPTIONS = [
  { value: 1, label: "Every 1 day (urgent / walk-in)" },
  { value: 3, label: "Every 3 days (closing soon)" },
  { value: 7, label: "Every 7 days (standard)" },
  { value: 14, label: "Every 14 days (rolling)" },
  { value: 30, label: "Every 30 days (government / long cycle)" },
] as const;

export type VerificationBucket =
  | "all_attention"
  | "due_today"
  | "overdue"
  | "upcoming_deadlines"
  | "recently_closed"
  | "requires_correction"
  | "inaccessible_destination"
  | "needs_check"
  | "all_active";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the UTC start and end boundaries for the current calendar day in IST
 * (Asia/Kolkata, UTC+05:30). Keeps dashboard & verification queues aligned with
 * the Indian market.
 */
export function getIstDayBounds(now: Date = new Date()): {
  startOfDayIso: string;
  endOfDayIso: string;
} {
  const istMs = now.getTime() + IST_OFFSET_MS;
  const istDayStartMs = Math.floor(istMs / DAY_MS) * DAY_MS;
  const utcStartMs = istDayStartMs - IST_OFFSET_MS;
  const utcEndMs = utcStartMs + DAY_MS - 1;
  return {
    startOfDayIso: new Date(utcStartMs).toISOString(),
    endOfDayIso: new Date(utcEndMs).toISOString(),
  };
}

/**
 * Computes the next verification due timestamp from a baseline verification time
 * and a configurable interval (clamped safely between 1 and 365 days).
 */
export function computeNextVerificationDueAt(
  verifiedAtIso: string,
  intervalDays: number = DEFAULT_VERIFICATION_INTERVAL_DAYS
): string {
  const baseMs = new Date(verifiedAtIso).getTime();
  const safeBaseMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  const clampedDays = Math.min(
    365,
    Math.max(1, Math.round(Number.isFinite(intervalDays) ? intervalDays : DEFAULT_VERIFICATION_INTERVAL_DAYS))
  );
  return new Date(safeBaseMs + clampedDays * DAY_MS).toISOString();
}

export interface VerificationClassification {
  isActivePublic: boolean;
  isDueToday: boolean;
  isOverdue: boolean;
  isDeadlineApproaching: boolean;
  isDeadlinePassedNeedsCheck: boolean;
  isRecentlyClosed: boolean;
  requiresCorrection: boolean;
  destinationInaccessible: boolean;
  needsCheck: boolean;
  needsAttention: boolean;
  /**
   * Always false automatically — passed deadlines, old postings, or failed HTTP
   * checks ONLY flag re-verification; closure requires explicit admin action or
   * authoritative employer confirmation.
   */
  shouldAutoClose: false;
  suggestedStatusAction: "verify_and_keep" | "reverify_deadline" | "reverify_link" | "fix_data" | "none";
}

export function classifyOpportunityVerification(
  item: Pick<
    AdminOpportunityListItem,
    | "status"
    | "lastVerifiedAt"
    | "nextVerificationDueAt"
    | "verificationIntervalDays"
    | "applicationDeadline"
    | "needsReverification"
    | "requiresCorrection"
    | "destinationInaccessible"
    | "updatedAt"
  >,
  now: Date = new Date()
): VerificationClassification {
  const isActivePublic =
    item.status === "published" || item.status === "closing_soon";
  const { startOfDayIso, endOfDayIso } = getIstDayBounds(now);
  const startOfDayMs = new Date(startOfDayIso).getTime();
  const endOfDayMs = new Date(endOfDayIso).getTime();
  const nowMs = now.getTime();

  const dueIso =
    item.nextVerificationDueAt ??
    (isActivePublic
      ? computeNextVerificationDueAt(
          item.lastVerifiedAt,
          item.verificationIntervalDays ?? DEFAULT_VERIFICATION_INTERVAL_DAYS
        )
      : null);
  const dueMs = dueIso ? new Date(dueIso).getTime() : Number.NaN;

  const isOverdue =
    isActivePublic && Number.isFinite(dueMs) && dueMs < startOfDayMs;
  const isDueToday =
    isActivePublic &&
    Number.isFinite(dueMs) &&
    dueMs >= startOfDayMs &&
    dueMs <= endOfDayMs;

  const deadlineMs = item.applicationDeadline
    ? new Date(item.applicationDeadline).getTime()
    : Number.NaN;
  const isDeadlineApproaching =
    isActivePublic &&
    Number.isFinite(deadlineMs) &&
    deadlineMs >= nowMs &&
    deadlineMs <= nowMs + 7 * DAY_MS;
  const isDeadlinePassedNeedsCheck =
    isActivePublic && Number.isFinite(deadlineMs) && deadlineMs < nowMs;

  const updatedMs = new Date(item.updatedAt).getTime();
  const isRecentlyClosed =
    (item.status === "closed" || item.status === "expired") &&
    Number.isFinite(updatedMs) &&
    updatedMs >= nowMs - 14 * DAY_MS;

  const requiresCorrection = Boolean(item.requiresCorrection);
  const destinationInaccessible = Boolean(item.destinationInaccessible);
  const needsCheck =
    Boolean(item.needsReverification) || isDeadlinePassedNeedsCheck;

  const needsAttention =
    isOverdue ||
    isDueToday ||
    requiresCorrection ||
    destinationInaccessible ||
    needsCheck;

  let suggestedStatusAction: VerificationClassification["suggestedStatusAction"] =
    "none";
  if (destinationInaccessible) {
    suggestedStatusAction = "reverify_link";
  } else if (requiresCorrection) {
    suggestedStatusAction = "fix_data";
  } else if (isDeadlinePassedNeedsCheck) {
    suggestedStatusAction = "reverify_deadline";
  } else if (isOverdue || isDueToday || item.needsReverification) {
    suggestedStatusAction = "verify_and_keep";
  }

  return {
    isActivePublic,
    isDueToday,
    isOverdue,
    isDeadlineApproaching,
    isDeadlinePassedNeedsCheck,
    isRecentlyClosed,
    requiresCorrection,
    destinationInaccessible,
    needsCheck,
    needsAttention,
    shouldAutoClose: false,
    suggestedStatusAction,
  };
}

/**
 * Ensures transitions to `closed` or `expired` always carry an explicit
 * administrator confirmation reason; never silently auto-closes.
 */
export function isExplicitClosureStatus(status: OpportunityStatus): boolean {
  return status === "closed" || status === "expired";
}

export function filterByVerificationBucket(
  items: AdminOpportunityListItem[],
  bucket: VerificationBucket,
  now: Date = new Date()
): AdminOpportunityListItem[] {
  return items.filter((item) => {
    const c = classifyOpportunityVerification(item, now);
    switch (bucket) {
      case "all_attention":
        return c.needsAttention;
      case "due_today":
        return c.isDueToday;
      case "overdue":
        return c.isOverdue;
      case "upcoming_deadlines":
        return c.isDeadlineApproaching;
      case "recently_closed":
        return c.isRecentlyClosed;
      case "requires_correction":
        return c.requiresCorrection;
      case "inaccessible_destination":
        return c.destinationInaccessible;
      case "needs_check":
        return c.needsCheck;
      case "all_active":
        return c.isActivePublic;
    }
  });
}
