import type { OpportunityCardView } from "@/types/domain";
import {
  employmentTypeLabels,
  formatCompensation,
  formatDateIST,
} from "@/lib/formatters";
import type {
  AlertCriteria,
  AlertFrequency,
  AlertSubscriptionStatus,
} from "@/lib/notifications/schemas";
import type { EmailProvider } from "@/lib/notifications/provider";
import {
  buildOpportunityAlertEmail,
  type EmailOpportunityItem,
} from "@/lib/notifications/templates";

export type NotificationType =
  | "verification"
  | "immediate_alert"
  | "daily_digest"
  | "weekly_digest"
  | "deadline_reminder"
  | "company_alert"
  | "admin_test";

export type NotificationDeliveryStatus =
  | "queued"
  | "sent"
  | "skipped_suppressed"
  | "skipped_duplicate"
  | "failed"
  | "test_mode";

export interface NotificationSubscriptionRecord {
  id: string;
  emailNormalized: string;
  status: AlertSubscriptionStatus;
  frequency: AlertFrequency;
  criteria: AlertCriteria;
  notifyImmediate: boolean;
  notifyDaily: boolean;
  notifyWeekly: boolean;
  notifyDeadlines: boolean;
  notifyCompanyAlerts: boolean;
  followedCompanyIds: string[];
  verifiedAt: string | null;
}

export interface NotificationDigestRecord {
  id: string;
  digestType: "daily" | "weekly";
  periodKey: string;
  status: "running" | "completed" | "partial" | "failed" | "test_mode";
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  startedAt: string;
  finishedAt: string | null;
}

export interface DeliveryEventWriteInput {
  subscriptionId: string | null;
  opportunityId: string | null;
  digestId: string | null;
  notificationType: NotificationType;
  status: NotificationDeliveryStatus;
  dedupeKey: string;
  provider: string;
  providerMessageId?: string | null;
  attemptCount: number;
  lastError?: string | null;
  metadata?: Record<string, unknown>;
  sentAt?: string | null;
}

export interface NotificationEngineStore {
  listActiveSubscriptions(): Promise<NotificationSubscriptionRecord[]>;
  isEmailSuppressed(emailNormalized: string): Promise<boolean>;
  hasDeliveryDedupeKey(dedupeKey: string): Promise<boolean>;
  recordDeliveryEvent(event: DeliveryEventWriteInput): Promise<void>;
  getOrCreateDigest(
    digestType: "daily" | "weekly",
    periodKey: string
  ): Promise<{ digest: NotificationDigestRecord; alreadyExists: boolean }>;
  finalizeDigest(
    digestId: string,
    patch: Pick<
      NotificationDigestRecord,
      "status" | "recipientCount" | "sentCount" | "failedCount" | "skippedCount" | "finishedAt"
    >
  ): Promise<void>;
  getActionUrlsForSubscription(subscriptionId: string): Promise<{
    manageUrl: string;
    unsubscribeUrl: string;
  }>;
}

/**
 * Formats an ISO timestamp into an IST YYYY-MM-DD period key (Asia/Kolkata).
 */
export function getIstDateKey(nowMs: number = Date.now()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  return formatter.format(new Date(nowMs));
}

/**
 * Formats an ISO timestamp into an IST ISO-like week key `YYYY-Www`.
 */
export function getIstWeekKey(nowMs: number = Date.now()): string {
  const dateStr = getIstDateKey(nowMs);
  const parts = dateStr.split("-").map(Number);
  const y = parts[0] ?? 1970;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function hasWholeWordToken(haystack: string, needle: string): boolean {
  const clean = needle.trim().toLowerCase();
  if (!clean) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(haystack);
}

/**
 * Pure predicate deciding whether a published opportunity matches an alert's
 * public filter criteria. Never matches closed/draft/archived opportunities.
 */
export function opportunityMatchesAlertCriteria(
  opp: OpportunityCardView,
  criteria: AlertCriteria
): boolean {
  if (opp.status !== "published" && opp.status !== "closing_soon") {
    return false;
  }

  if (criteria.keywords) {
    const terms = criteria.keywords
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const haystack = `${opp.title} ${opp.summary} ${opp.company.name} ${opp.requiredSkills.map((s) => s.name).join(" ")}`.toLowerCase();
    if (terms.length > 0 && !terms.every((t) => haystack.includes(t))) {
      return false;
    }
  }

  if (criteria.companyIds.length > 0 && !criteria.companyIds.includes(opp.company.id)) {
    return false;
  }

  if (criteria.companyNames.length > 0) {
    const nameLower = opp.company.name.toLowerCase();
    if (!criteria.companyNames.some((cn) => nameLower.includes(cn.toLowerCase()))) {
      return false;
    }
  }

  if (criteria.locationSlugs.length > 0) {
    const oppSlugs = new Set(opp.locations.map((l) => l.slug.toLowerCase()));
    if (!criteria.locationSlugs.some((slug) => oppSlugs.has(slug.toLowerCase()))) {
      return false;
    }
  }

  if (criteria.states.length > 0) {
    const oppStates = new Set(opp.locations.map((l) => l.state.toLowerCase()));
    if (!criteria.states.some((st) => oppStates.has(st.toLowerCase()))) {
      return false;
    }
  }

  if (criteria.workModes.length > 0 && !criteria.workModes.includes(opp.workMode)) {
    return false;
  }

  if (
    criteria.employmentTypes.length > 0 &&
    !criteria.employmentTypes.includes(opp.employmentType)
  ) {
    return false;
  }

  if (criteria.experience && criteria.experience !== "any") {
    if (criteria.experience === "internship" && opp.employmentType !== "internship") {
      return false;
    }
    if (criteria.experience === "fresher" && opp.experienceBand !== "fresher" && opp.experienceBand !== "any") {
      return false;
    }
    if (criteria.experience === "entry_0_1") {
      if (opp.minExperienceYears !== null) {
        if (opp.minExperienceYears > 1) return false;
      } else if (
        opp.experienceBand !== "fresher" &&
        opp.experienceBand !== "entry_0_2" &&
        opp.experienceBand !== "any"
      ) {
        return false;
      }
    }
    if (criteria.experience === "entry_1_2") {
      if (opp.minExperienceYears !== null) {
        if (opp.minExperienceYears > 2) return false;
      } else if (
        opp.experienceBand !== "fresher" &&
        opp.experienceBand !== "entry_0_2" &&
        opp.experienceBand !== "any"
      ) {
        return false;
      }
    }
    if (criteria.experience === "entry_0_2" && opp.experienceBand !== "entry_0_2" && opp.experienceBand !== "fresher" && opp.experienceBand !== "any") {
      return false;
    }
    if (criteria.experience === "mid_2_5" && opp.experienceBand !== "mid_2_5" && opp.experienceBand !== "any") {
      return false;
    }
    if (criteria.experience === "senior_5_plus" && opp.experienceBand !== "senior_5_plus" && opp.experienceBand !== "any") {
      return false;
    }
  }

  if (criteria.categories.length > 0) {
    const slug = opp.category?.slug.toLowerCase() ?? "";
    if (!criteria.categories.some((c) => c.toLowerCase() === slug)) {
      return false;
    }
  }

  if (criteria.skills.length > 0) {
    const skillText = [
      ...opp.requiredSkills.map((s) => s.name),
      ...(opp.preferredSkills ?? []).map((s) => s.name),
      opp.title,
      opp.summary,
    ]
      .join(" ")
      .toLowerCase();
    if (!criteria.skills.some((sk) => hasWholeWordToken(skillText, sk))) {
      return false;
    }
  }

  return true;
}

function toEmailItem(opp: OpportunityCardView, siteUrl: string): EmailOpportunityItem {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    title: opp.title,
    companyName: opp.company.name,
    locationText:
      opp.locations.length > 0
        ? opp.locations.map((l) => l.city).join(", ")
        : "India (see listing)",
    employmentTypeLabel: employmentTypeLabels[opp.employmentType],
    compensationText: formatCompensation(opp.compensation),
    deadlineLabel: opp.applicationDeadline ? formatDateIST(opp.applicationDeadline) : null,
    url: `${base}/opportunities/${opp.slug}`,
  };
}

export interface ProcessNotificationOptions {
  siteName: string;
  siteUrl: string;
  mode: "immediate" | "daily_digest" | "weekly_digest" | "deadline_reminders" | "company_alerts";
  opportunities: OpportunityCardView[];
  store: NotificationEngineStore;
  provider: EmailProvider;
  maxRetries?: number;
  nowMs?: number;
  deadlineWindowDays?: number;
}

export interface ProcessNotificationResult {
  mode: ProcessNotificationOptions["mode"];
  periodKey: string;
  alreadyProcessed: boolean;
  sent: number;
  testMode: number;
  skippedDuplicate: number;
  skippedSuppressed: number;
  failed: number;
}

async function sendWithBoundedRetry(
  provider: EmailProvider,
  request: Parameters<EmailProvider["send"]>[0],
  maxRetries: number
) {
  let attempts = 0;
  let lastResult = await provider.send(request);
  attempts += 1;

  while (!lastResult.ok && lastResult.retryable && attempts <= maxRetries) {
    lastResult = await provider.send(request);
    attempts += 1;
  }

  return { result: lastResult, attempts };
}

/**
 * Idempotent notification execution engine.
 * Safe to invoke multiple times with the same inputs — duplicate emails are
 * blocked via deterministic `dedupeKey` checks (backed by a UNIQUE constraint in Postgres).
 */
export async function processNotifications(
  options: ProcessNotificationOptions
): Promise<ProcessNotificationResult> {
  const nowMs = options.nowMs ?? Date.now();
  const maxRetries = Math.min(Math.max(options.maxRetries ?? 2, 0), 3);
  const deadlineWindowDays = options.deadlineWindowDays ?? 3;
  const periodKey =
    options.mode === "weekly_digest"
      ? `weekly:${getIstWeekKey(nowMs)}`
      : options.mode === "daily_digest"
        ? `daily:${getIstDateKey(nowMs)}`
        : `${options.mode}:${getIstDateKey(nowMs)}`;

  const summary: ProcessNotificationResult = {
    mode: options.mode,
    periodKey,
    alreadyProcessed: false,
    sent: 0,
    testMode: 0,
    skippedDuplicate: 0,
    skippedSuppressed: 0,
    failed: 0,
  };

  let digestId: string | null = null;
  if (options.mode === "daily_digest" || options.mode === "weekly_digest") {
    const digestType = options.mode === "daily_digest" ? "daily" : "weekly";
    const { digest, alreadyExists } = await options.store.getOrCreateDigest(
      digestType,
      periodKey
    );
    digestId = digest.id;
    if (alreadyExists && digest.status !== "running" && digest.status !== "failed") {
      summary.alreadyProcessed = true;
      return summary;
    }
  }

  const subscriptions = await options.store.listActiveSubscriptions();
  let recipientsProcessed = 0;

  for (const sub of subscriptions) {
    if (sub.status !== "active" || !sub.verifiedAt) continue;

    // Respect opt-in toggles strictly
    if (options.mode === "immediate" && !sub.notifyImmediate) continue;
    if (options.mode === "daily_digest" && !sub.notifyDaily) continue;
    if (options.mode === "weekly_digest" && !sub.notifyWeekly) continue;
    if (options.mode === "deadline_reminders" && !sub.notifyDeadlines) continue;
    if (
      options.mode === "company_alerts" &&
      (!sub.notifyCompanyAlerts || sub.followedCompanyIds.length === 0)
    ) {
      continue;
    }

    const suppressed = await options.store.isEmailSuppressed(sub.emailNormalized);
    if (suppressed) {
      summary.skippedSuppressed += 1;
      continue;
    }

    // Per-opportunity notification types (immediate, deadline, company)
    if (
      options.mode === "immediate" ||
      options.mode === "deadline_reminders" ||
      options.mode === "company_alerts"
    ) {
      const relevant = options.opportunities.filter((opp) => {
        if (opp.status !== "published" && opp.status !== "closing_soon") return false;
        if (options.mode === "company_alerts") {
          return sub.followedCompanyIds.includes(opp.company.id);
        }
        if (options.mode === "deadline_reminders") {
          if (!opp.applicationDeadline) return false;
          const diffDays =
            (new Date(opp.applicationDeadline).getTime() - nowMs) / (1000 * 60 * 60 * 24);
          if (diffDays < 0 || diffDays > deadlineWindowDays) return false;
          return opportunityMatchesAlertCriteria(opp, sub.criteria);
        }
        return opportunityMatchesAlertCriteria(opp, sub.criteria);
      });

      for (const opp of relevant) {
        const typeKey: NotificationType =
          options.mode === "immediate"
            ? "immediate_alert"
            : options.mode === "deadline_reminders"
              ? "deadline_reminder"
              : "company_alert";
        const dedupeKey = `${typeKey}:${sub.id}:${opp.id}`;

        if (await options.store.hasDeliveryDedupeKey(dedupeKey)) {
          summary.skippedDuplicate += 1;
          continue;
        }

        const urls = await options.store.getActionUrlsForSubscription(sub.id);
        const heading =
          options.mode === "deadline_reminders"
            ? "Application deadline approaching"
            : options.mode === "company_alerts"
              ? `New role from ${opp.company.name}`
              : "New matching opportunity";
        const subject =
          options.mode === "deadline_reminders"
            ? `Deadline reminder: ${opp.title} at ${opp.company.name}`
            : options.mode === "company_alerts"
              ? `${opp.company.name} posted: ${opp.title}`
              : `New match: ${opp.title} at ${opp.company.name}`;
        const intro =
          options.mode === "deadline_reminders"
            ? "An opportunity matching your alert preferences has an approaching deadline."
            : options.mode === "company_alerts"
              ? "You opted in to receive updates when this followed company publishes a new role."
              : "A newly published opportunity matches your saved alert filters.";

        const rendered = buildOpportunityAlertEmail({
          siteName: options.siteName,
          heading,
          subject,
          intro,
          items: [toEmailItem(opp, options.siteUrl)],
          manageUrl: urls.manageUrl,
          unsubscribeUrl: urls.unsubscribeUrl,
          footerReason:
            "Sent because you verified optional email job alerts. No candidate account exists.",
        });

        const { result, attempts } = await sendWithBoundedRetry(
          options.provider,
          {
            to: sub.emailNormalized,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
            unsubscribeUrl: urls.unsubscribeUrl,
            idempotencyKey: dedupeKey,
          },
          maxRetries
        );

        recipientsProcessed += 1;
        if (result.ok && result.mode === "live") {
          summary.sent += 1;
          await options.store.recordDeliveryEvent({
            subscriptionId: sub.id,
            opportunityId: opp.id,
            digestId: null,
            notificationType: typeKey,
            status: "sent",
            dedupeKey,
            provider: result.provider,
            providerMessageId: result.messageId,
            attemptCount: attempts,
            sentAt: new Date(nowMs).toISOString(),
          });
        } else if (result.ok && result.mode === "test_mode") {
          summary.testMode += 1;
          await options.store.recordDeliveryEvent({
            subscriptionId: sub.id,
            opportunityId: opp.id,
            digestId: null,
            notificationType: typeKey,
            status: "test_mode",
            dedupeKey,
            provider: result.provider,
            providerMessageId: result.messageId,
            attemptCount: attempts,
            metadata: { note: "Provider unconfigured; email not sent live." },
          });
        } else if (!result.ok) {
          summary.failed += 1;
          await options.store.recordDeliveryEvent({
            subscriptionId: sub.id,
            opportunityId: opp.id,
            digestId: null,
            notificationType: typeKey,
            status: "failed",
            dedupeKey,
            provider: result.provider,
            attemptCount: attempts,
            lastError: result.error,
          });
        }
      }
      continue;
    }

    // Digest notification types (daily / weekly)
    const matched = options.opportunities
      .filter((opp) => opportunityMatchesAlertCriteria(opp, sub.criteria))
      .slice(0, options.mode === "weekly_digest" ? 20 : 10);

    if (matched.length === 0) continue;

    const digestNotificationType: NotificationType =
      options.mode === "daily_digest" ? "daily_digest" : "weekly_digest";
    const dedupeKey = `${digestNotificationType}:${periodKey}:${sub.id}`;

    if (await options.store.hasDeliveryDedupeKey(dedupeKey)) {
      summary.skippedDuplicate += 1;
      continue;
    }

    const urls = await options.store.getActionUrlsForSubscription(sub.id);
    const label = options.mode === "daily_digest" ? "Daily" : "Weekly";
    const rendered = buildOpportunityAlertEmail({
      siteName: options.siteName,
      heading: `${label} job alert digest`,
      subject: `${label} Digest: ${matched.length} matching role${matched.length === 1 ? "" : "s"}`,
      intro: `Here ${matched.length === 1 ? "is" : "are"} ${matched.length} published opportunit${matched.length === 1 ? "y" : "ies"} matching your alert preferences.`,
      items: matched.map((opp) => toEmailItem(opp, options.siteUrl)),
      manageUrl: urls.manageUrl,
      unsubscribeUrl: urls.unsubscribeUrl,
      footerReason: `Sent as your opted-in ${label.toLowerCase()} email digest (${periodKey}).`,
    });

    const { result, attempts } = await sendWithBoundedRetry(
      options.provider,
      {
        to: sub.emailNormalized,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        unsubscribeUrl: urls.unsubscribeUrl,
        idempotencyKey: dedupeKey,
      },
      maxRetries
    );

    recipientsProcessed += 1;
    if (result.ok && result.mode === "live") {
      summary.sent += 1;
      await options.store.recordDeliveryEvent({
        subscriptionId: sub.id,
        opportunityId: null,
        digestId,
        notificationType: digestNotificationType,
        status: "sent",
        dedupeKey,
        provider: result.provider,
        providerMessageId: result.messageId,
        attemptCount: attempts,
        metadata: { itemCount: matched.length, periodKey },
        sentAt: new Date(nowMs).toISOString(),
      });
    } else if (result.ok && result.mode === "test_mode") {
      summary.testMode += 1;
      await options.store.recordDeliveryEvent({
        subscriptionId: sub.id,
        opportunityId: null,
        digestId,
        notificationType: digestNotificationType,
        status: "test_mode",
        dedupeKey,
        provider: result.provider,
        providerMessageId: result.messageId,
        attemptCount: attempts,
        metadata: { itemCount: matched.length, periodKey, note: "Test mode only" },
      });
    } else if (!result.ok) {
      summary.failed += 1;
      await options.store.recordDeliveryEvent({
        subscriptionId: sub.id,
        opportunityId: null,
        digestId,
        notificationType: digestNotificationType,
        status: "failed",
        dedupeKey,
        provider: result.provider,
        attemptCount: attempts,
        lastError: result.error,
        metadata: { itemCount: matched.length, periodKey },
      });
    }
  }

  if (digestId) {
    const finalStatus =
      summary.failed > 0 && summary.sent === 0 && summary.testMode === 0
        ? "failed"
        : summary.failed > 0
          ? "partial"
          : summary.testMode > 0 && summary.sent === 0
            ? "test_mode"
            : "completed";
    await options.store.finalizeDigest(digestId, {
      status: finalStatus,
      recipientCount: recipientsProcessed,
      sentCount: summary.sent,
      failedCount: summary.failed,
      skippedCount: summary.skippedDuplicate + summary.skippedSuppressed,
      finishedAt: new Date(nowMs).toISOString(),
    });
  }

  return summary;
}
