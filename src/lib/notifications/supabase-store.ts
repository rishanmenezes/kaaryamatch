import "server-only";
import { siteConfig } from "@/config/site";
import {
  getEmailProviderConfig,
  getNotificationSecurityConfig,
} from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import {
  createMockEmailProvider,
  createResendEmailProvider,
  type EmailProvider,
} from "@/lib/notifications/provider";
import {
  computeVerificationExpiryIso,
  DEFAULT_VERIFICATION_TTL_HOURS,
  generateOpaqueToken,
  hashOpaqueToken,
  isTokenExpired,
  maskEmailForLog,
} from "@/lib/notifications/tokens";
import {
  CONSENT_VERSION,
  createEmptyAlertCriteria,
  summarizeAlertCriteria,
  type AlertCriteria,
  type AlertFrequency,
  type AlertManageUpdateInput,
  type AlertSubscribeInput,
  type AlertSubscriptionStatus,
} from "@/lib/notifications/schemas";
import { buildVerificationEmail } from "@/lib/notifications/templates";
import type {
  DeliveryEventWriteInput,
  NotificationDigestRecord,
  NotificationEngineStore,
  NotificationSubscriptionRecord,
} from "@/lib/notifications/engine";

export function getConfiguredEmailProvider(): EmailProvider {
  const cfg = getEmailProviderConfig();
  if (cfg.isLiveReady && cfg.resendApiKey && cfg.from) {
    return createResendEmailProvider({
      apiKey: cfg.resendApiKey,
      from: cfg.from,
      replyTo: cfg.replyTo,
    });
  }
  return createMockEmailProvider();
}

export interface AlertServiceStatus {
  serviceRoleReady: boolean;
  emailProviderReady: boolean;
  emailProviderName: string;
  cronSecretReady: boolean;
}

export function getAlertServiceStatus(): AlertServiceStatus {
  const emailCfg = getEmailProviderConfig();
  const secCfg = getNotificationSecurityConfig();
  return {
    serviceRoleReady: secCfg.hasServiceRoleKey,
    emailProviderReady: emailCfg.isLiveReady,
    emailProviderName: emailCfg.provider,
    cronSecretReady: secCfg.hasCronSecret,
  };
}

export type ServiceOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

const GENERIC_SUBSCRIBE_MESSAGE =
  "If this email address is eligible for alerts, a one-time verification request has been prepared.";

export async function consumeRateLimit(
  scopeKey: string,
  windowMinutes: number,
  maxRequests: number
): Promise<boolean> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return false;

  const bucketMs = windowMinutes * 60 * 1000;
  const windowStartedAt = new Date(Math.floor(Date.now() / bucketMs) * bucketMs).toISOString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: existing, error: readErr } = await supabase
      .from("notification_rate_limits")
      .select("id, request_count")
      .eq("scope_key", scopeKey)
      .eq("window_started_at", windowStartedAt)
      .maybeSingle();

    if (readErr) return false;

    if (!existing) {
      const { error: insErr } = await supabase.from("notification_rate_limits").insert({
        scope_key: scopeKey,
        window_started_at: windowStartedAt,
        request_count: 1,
      });
      if (!insErr) return true;
      if (insErr.code !== "23505") return false;
      continue;
    }

    const nextCount = Number(existing.request_count) + 1;
    if (nextCount > maxRequests) {
      return false;
    }

    const { data: updated, error: updErr } = await supabase
      .from("notification_rate_limits")
      .update({ request_count: nextCount })
      .eq("id", existing.id)
      .eq("request_count", existing.request_count)
      .select("id")
      .maybeSingle();
    if (updErr) return false;
    if (updated?.id) return true;
  }

  return false;
}

async function issueOneTimeActionToken(
  subscriptionId: string,
  purpose: "verify" | "manage" | "unsubscribe",
  ttlHours: number
): Promise<{ rawToken: string; tokenHash: string }> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) {
    throw new Error("Supabase service client not configured");
  }
  const { tokenPepper } = getNotificationSecurityConfig();
  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken, tokenPepper);
  const expiresAt = computeVerificationExpiryIso(ttlHours);

  const { error } = await supabase.from("email_alert_verification_tokens").insert({
    subscription_id: subscriptionId,
    token_hash: tokenHash,
    purpose,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error("Failed to persist verification token");
  }
  return { rawToken, tokenHash };
}

export async function subscribeToEmailAlerts(
  input: AlertSubscribeInput,
  clientIpKey: string
): Promise<
  ServiceOutcome<{
    message: string;
    deliveryMode: "live" | "test_mode" | "suppressed";
  }>
> {
  if (!getEmailProviderConfig().isLiveReady) {
    return {
      ok: false,
      status: 503,
      error:
        "Email job alerts are currently disabled. You can still browse and save roles locally without an account.",
    };
  }
  const supabase = createSupabaseServiceClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error:
        "Email job alerts are temporarily unavailable. You can still browse and save roles locally without an account.",
    };
  }

  const { tokenPepper } = getNotificationSecurityConfig();
  const emailNormalized = input.email.trim().toLowerCase();
  const emailHashScope = hashOpaqueToken(emailNormalized, tokenPepper).slice(0, 24);
  const ipAllowed = await consumeRateLimit(`sub_ip:${clientIpKey}`, 15, 10);
  const emailAllowed = await consumeRateLimit(`sub_em:${emailHashScope}`, 60, 3);
  if (!ipAllowed || !emailAllowed) {
    return {
      ok: false,
      status: 429,
      error: "Too many alert requests. Please wait before trying again.",
    };
  }

  // Never re-email hard-bounced or complaint addresses; return generic message to avoid enumeration.
  const { data: suppression } = await supabase
    .from("email_suppression_list")
    .select("reason")
    .eq("email_normalized", emailNormalized)
    .maybeSingle();

  if (suppression && (suppression.reason === "hard_bounce" || suppression.reason === "complaint")) {
    return {
      ok: true,
      data: { message: GENERIC_SUBSCRIBE_MESSAGE, deliveryMode: "live" },
    };
  }

  const nowIso = new Date().toISOString();
  const manageRaw = generateOpaqueToken();
  const unsubRaw = generateOpaqueToken();
  const manageHash = hashOpaqueToken(manageRaw, tokenPepper);
  const unsubHash = hashOpaqueToken(unsubRaw, tokenPepper);

  const { data: existing } = await supabase
    .from("email_alert_subscriptions")
    .select("id, status")
    .eq("email_normalized", emailNormalized)
    .maybeSingle();

  let subscriptionId: string;
  if (existing) {
    if (existing.status === "active") {
      // Never overwrite an active subscriber's preferences or consent without
      // an authenticated manage token; return identical response to avoid enumeration.
      return {
        ok: true,
        data: { message: GENERIC_SUBSCRIBE_MESSAGE, deliveryMode: "live" },
      };
    }
    subscriptionId = existing.id as string;
    await supabase
      .from("email_alert_subscriptions")
      .update({
        status: "pending_verification",
        frequency: input.frequency,
        criteria_json: input.criteria,
        notify_immediate: input.notifyImmediate,
        notify_daily: input.notifyDaily,
        notify_weekly: input.notifyWeekly,
        notify_deadlines: input.notifyDeadlines,
        notify_company_alerts: input.notifyCompanyAlerts,
        followed_company_ids: input.followedCompanyIds,
        consent_recorded_at: nowIso,
        consent_version: CONSENT_VERSION,
        last_verification_sent_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", subscriptionId);
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("email_alert_subscriptions")
      .insert({
        email_normalized: emailNormalized,
        status: "pending_verification",
        frequency: input.frequency,
        criteria_json: input.criteria,
        notify_immediate: input.notifyImmediate,
        notify_daily: input.notifyDaily,
        notify_weekly: input.notifyWeekly,
        notify_deadlines: input.notifyDeadlines,
        notify_company_alerts: input.notifyCompanyAlerts,
        followed_company_ids: input.followedCompanyIds,
        consent_recorded_at: nowIso,
        consent_version: CONSENT_VERSION,
        last_verification_sent_at: nowIso,
        manage_token_hash: manageHash,
        unsubscribe_token_hash: unsubHash,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      return {
        ok: false,
        status: 500,
        error: "Unable to record alert request right now.",
      };
    }
    subscriptionId = inserted.id as string;
  }

  const { rawToken } = await issueOneTimeActionToken(
    subscriptionId,
    "verify",
    DEFAULT_VERIFICATION_TTL_HOURS
  );

  const verifyUrl = `${siteConfig.url}/alerts/verify?token=${encodeURIComponent(rawToken)}`;
  const emailContent = buildVerificationEmail({
    siteName: siteConfig.name,
    verifyUrl,
    expiresInHours: DEFAULT_VERIFICATION_TTL_HOURS,
    summaryLines: summarizeAlertCriteria(input.criteria),
  });

  const provider = getConfiguredEmailProvider();
  const sendRes = await provider.send({
    to: emailNormalized,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  const dedupeKey = `verify:${subscriptionId}:${Date.now()}`;
  await supabase.from("notification_delivery_events").insert({
    subscription_id: subscriptionId,
    notification_type: "verification",
    status: !sendRes.ok ? "failed" : sendRes.mode === "live" ? "sent" : "test_mode",
    dedupe_key: dedupeKey,
    provider: sendRes.provider,
    provider_message_id: sendRes.ok ? sendRes.messageId : null,
    attempt_count: 1,
    last_error: sendRes.ok ? null : sendRes.error,
    metadata_json: { recipientMasked: maskEmailForLog(emailNormalized) },
    sent_at: sendRes.ok && sendRes.mode === "live" ? nowIso : null,
  });

  return {
    ok: true,
    data: {
      message:
        sendRes.ok && sendRes.mode === "test_mode"
          ? "Email job alerts are temporarily unavailable right now, so no verification email was sent. You can continue browsing and saving roles locally."
          : GENERIC_SUBSCRIBE_MESSAGE,
      deliveryMode: sendRes.ok ? sendRes.mode : "test_mode",
    },
  };
}

export async function resendVerificationEmail(
  email: string,
  clientIpKey: string
): Promise<ServiceOutcome<{ message: string; deliveryMode: "live" | "test_mode" | "suppressed" }>> {
  if (!getEmailProviderConfig().isLiveReady) {
    return {
      ok: false,
      status: 503,
      error: "Email job alerts are currently disabled.",
    };
  }
  const supabase = createSupabaseServiceClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: "Email job alerts are temporarily unavailable. Please try again later.",
    };
  }

  const { tokenPepper } = getNotificationSecurityConfig();
  const emailNormalized = email.trim().toLowerCase();
  const emailHashScope = hashOpaqueToken(emailNormalized, tokenPepper).slice(0, 24);
  const ipAllowed = await consumeRateLimit(`resend_ip:${clientIpKey}`, 15, 5);
  const emailAllowed = await consumeRateLimit(`resend_em:${emailHashScope}`, 60, 2);
  if (!ipAllowed || !emailAllowed) {
    return {
      ok: false,
      status: 429,
      error: "Please wait before requesting another verification email.",
    };
  }

  const { data: sub } = await supabase
    .from("email_alert_subscriptions")
    .select("id, status, criteria_json")
    .eq("email_normalized", emailNormalized)
    .maybeSingle();

  if (!sub || sub.status !== "pending_verification") {
    // Anti-enumeration: identical generic response when missing or already active
    return {
      ok: true,
      data: { message: GENERIC_SUBSCRIBE_MESSAGE, deliveryMode: "live" },
    };
  }

  const { rawToken } = await issueOneTimeActionToken(
    sub.id as string,
    "verify",
    DEFAULT_VERIFICATION_TTL_HOURS
  );

  const verifyUrl = `${siteConfig.url}/alerts/verify?token=${encodeURIComponent(rawToken)}`;
  const emailContent = buildVerificationEmail({
    siteName: siteConfig.name,
    verifyUrl,
    expiresInHours: DEFAULT_VERIFICATION_TTL_HOURS,
    summaryLines: summarizeAlertCriteria(sub.criteria_json as AlertCriteria),
  });

  const provider = getConfiguredEmailProvider();
  const sendRes = await provider.send({
    to: emailNormalized,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  const nowIso = new Date().toISOString();
  await supabase
    .from("email_alert_subscriptions")
    .update({ last_verification_sent_at: nowIso, updated_at: nowIso })
    .eq("id", sub.id);

  await supabase.from("notification_delivery_events").insert({
    subscription_id: sub.id,
    notification_type: "verification",
    status: !sendRes.ok ? "failed" : sendRes.mode === "live" ? "sent" : "test_mode",
    dedupe_key: `verify_resend:${sub.id}:${Date.now()}`,
    provider: sendRes.provider,
    provider_message_id: sendRes.ok ? sendRes.messageId : null,
    attempt_count: 1,
    last_error: sendRes.ok ? null : sendRes.error,
    metadata_json: { resend: true, recipientMasked: maskEmailForLog(emailNormalized) },
    sent_at: sendRes.ok && sendRes.mode === "live" ? nowIso : null,
  });

  return {
    ok: true,
    data: {
      message:
        sendRes.ok && sendRes.mode === "test_mode"
          ? "Email delivery is temporarily unavailable right now, so no new verification email was sent."
          : GENERIC_SUBSCRIBE_MESSAGE,
      deliveryMode: sendRes.ok ? sendRes.mode : "test_mode",
    },
  };
}

export async function verifyAlertSubscriptionToken(
  rawToken: string
): Promise<ServiceOutcome<{ status: "active"; message: string; manageToken: string }>> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: "Email alert verification is temporarily unavailable. Please try again later.",
    };
  }

  const { tokenPepper } = getNotificationSecurityConfig();
  const tokenHash = hashOpaqueToken(rawToken, tokenPepper);

  const { data: tokenRow } = await supabase
    .from("email_alert_verification_tokens")
    .select("id, subscription_id, purpose, expires_at, used_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!tokenRow || tokenRow.purpose !== "verify") {
    return { ok: false, status: 400, error: "This verification link is invalid." };
  }

  if (tokenRow.used_at) {
    return {
      ok: false,
      status: 409,
      error: "This verification link has already been used.",
    };
  }

  if (isTokenExpired(tokenRow.expires_at as string)) {
    return {
      ok: false,
      status: 410,
      error: "This verification link has expired. Please request a new one.",
    };
  }

  const nowIso = new Date().toISOString();
  // Atomically claim token only if still unused (prevents race replay)
  const { data: claimed } = await supabase
    .from("email_alert_verification_tokens")
    .update({ used_at: nowIso })
    .eq("id", tokenRow.id)
    .is("used_at", null)
    .select("id")
    .maybeSingle();

  if (!claimed) {
    return {
      ok: false,
      status: 409,
      error: "This verification link has already been used.",
    };
  }

  const { rawToken: manageToken } = await issueOneTimeActionToken(
    tokenRow.subscription_id as string,
    "manage",
    24 * 30
  );
  const manageHash = hashOpaqueToken(manageToken, tokenPepper);

  const { data: sub } = await supabase
    .from("email_alert_subscriptions")
    .update({
      status: "active",
      verified_at: nowIso,
      paused_at: null,
      unsubscribed_at: null,
      manage_token_hash: manageHash,
      updated_at: nowIso,
    })
    .eq("id", tokenRow.subscription_id)
    .select("email_normalized")
    .maybeSingle();

  // Only clear prior voluntary `unsubscribed` suppression upon fresh double opt-in.
  if (sub?.email_normalized) {
    await supabase
      .from("email_suppression_list")
      .delete()
      .eq("email_normalized", sub.email_normalized)
      .eq("reason", "unsubscribed");
  }

  return {
    ok: true,
    data: {
      status: "active",
      message: "Your email job alerts are now verified and active.",
      manageToken,
    },
  };
}

async function resolveSubscriptionByManageToken(
  rawToken: string
): Promise<
  | { errorStatus: 404 | 503; error: string }
  | { supabase: NonNullable<ReturnType<typeof createSupabaseServiceClient>>; subscriptionId: string }
> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return { errorStatus: 503 as const, error: "Server configuration missing." };

  const { tokenPepper } = getNotificationSecurityConfig();
  const tokenHash = hashOpaqueToken(rawToken, tokenPepper);

  const { data: tokenRow } = await supabase
    .from("email_alert_verification_tokens")
    .select("subscription_id, expires_at")
    .eq("token_hash", tokenHash)
    .eq("purpose", "manage")
    .maybeSingle();

  let subscriptionId: string | null = null;
  if (tokenRow) {
    if (!isTokenExpired(tokenRow.expires_at as string)) {
      subscriptionId = tokenRow.subscription_id as string;
    }
    // Never fall through to permanent manage_token_hash if a time-limited token row exists and expired
  } else {
    const { data: direct } = await supabase
      .from("email_alert_subscriptions")
      .select("id")
      .eq("manage_token_hash", tokenHash)
      .maybeSingle();
    if (direct) subscriptionId = direct.id as string;
  }

  if (!subscriptionId) {
    return {
      errorStatus: 404 as const,
      error: "This preference management link is invalid or expired.",
    };
  }

  return { supabase, subscriptionId };
}

export interface PublicSubscriptionView {
  maskedEmail: string;
  status: AlertSubscriptionStatus;
  frequency: AlertFrequency;
  criteria: AlertCriteria;
  notifyImmediate: boolean;
  notifyDaily: boolean;
  notifyWeekly: boolean;
  notifyDeadlines: boolean;
  notifyCompanyAlerts: boolean;
  consentVersion: string;
  verifiedAt: string | null;
}

export async function getSubscriptionManageView(
  rawToken: string
): Promise<ServiceOutcome<PublicSubscriptionView>> {
  const resolved = await resolveSubscriptionByManageToken(rawToken);
  if ("error" in resolved) {
    return { ok: false, status: resolved.errorStatus, error: resolved.error };
  }

  const { data } = await resolved.supabase
    .from("email_alert_subscriptions")
    .select(
      "email_normalized, status, frequency, criteria_json, notify_immediate, notify_daily, notify_weekly, notify_deadlines, notify_company_alerts, consent_version, verified_at"
    )
    .eq("id", resolved.subscriptionId)
    .maybeSingle();

  if (!data) {
    return { ok: false, status: 404, error: "Subscription not found." };
  }

  return {
    ok: true,
    data: {
      maskedEmail: maskEmailForLog(data.email_normalized as string),
      status: data.status as AlertSubscriptionStatus,
      frequency: data.frequency as AlertFrequency,
      criteria: data.criteria_json as AlertCriteria,
      notifyImmediate: Boolean(data.notify_immediate),
      notifyDaily: Boolean(data.notify_daily),
      notifyWeekly: Boolean(data.notify_weekly),
      notifyDeadlines: Boolean(data.notify_deadlines),
      notifyCompanyAlerts: Boolean(data.notify_company_alerts),
      consentVersion: data.consent_version as string,
      verifiedAt: (data.verified_at as string | null) ?? null,
    },
  };
}

export async function updateSubscriptionByManageToken(
  input: AlertManageUpdateInput
): Promise<ServiceOutcome<PublicSubscriptionView>> {
  const resolved = await resolveSubscriptionByManageToken(input.token);
  if ("error" in resolved) {
    return { ok: false, status: resolved.errorStatus, error: resolved.error };
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: nowIso };

  if (input.action === "pause") {
    patch.status = "paused";
    patch.paused_at = nowIso;
  } else if (input.action === "resume") {
    const { data: currentSub } = await resolved.supabase
      .from("email_alert_subscriptions")
      .select("status")
      .eq("id", resolved.subscriptionId)
      .maybeSingle();
    if (!currentSub || currentSub.status !== "paused") {
      return {
        ok: false,
        status: 409,
        error: "Only paused subscriptions can be resumed. Please subscribe again with fresh verification.",
      };
    }
    patch.status = "active";
    patch.paused_at = null;
  } else if (input.action === "unsubscribe") {
    patch.status = "unsubscribed";
    patch.unsubscribed_at = nowIso;
    patch.manage_token_hash = null;
  }

  if (input.frequency !== undefined) patch.frequency = input.frequency;
  if (input.criteria !== undefined) patch.criteria_json = input.criteria;
  if (input.notifyImmediate !== undefined) patch.notify_immediate = input.notifyImmediate;
  if (input.notifyDaily !== undefined) patch.notify_daily = input.notifyDaily;
  if (input.notifyWeekly !== undefined) patch.notify_weekly = input.notifyWeekly;
  if (input.notifyDeadlines !== undefined) patch.notify_deadlines = input.notifyDeadlines;
  if (input.notifyCompanyAlerts !== undefined) {
    patch.notify_company_alerts = input.notifyCompanyAlerts;
  }
  if (input.followedCompanyIds !== undefined) {
    patch.followed_company_ids = input.followedCompanyIds;
  }

  const { data: updated, error } = await resolved.supabase
    .from("email_alert_subscriptions")
    .update(patch)
    .eq("id", resolved.subscriptionId)
    .select("email_normalized")
    .maybeSingle();

  if (error || !updated) {
    return { ok: false, status: 500, error: "Could not update alert preferences." };
  }

  if (input.action === "unsubscribe") {
    await resolved.supabase
      .from("email_alert_verification_tokens")
      .delete()
      .eq("subscription_id", resolved.subscriptionId)
      .eq("purpose", "manage");
    const { data: existingSup } = await resolved.supabase
      .from("email_suppression_list")
      .select("reason")
      .eq("email_normalized", updated.email_normalized)
      .maybeSingle();
    if (
      !existingSup ||
      (existingSup.reason !== "hard_bounce" && existingSup.reason !== "complaint")
    ) {
      await resolved.supabase.from("email_suppression_list").upsert(
        {
          email_normalized: updated.email_normalized,
          reason: "unsubscribed",
          notes: "Voluntary unsubscribe via preference center",
          updated_at: nowIso,
        },
        { onConflict: "email_normalized" }
      );
    }
    return {
      ok: true,
      data: {
        maskedEmail: maskEmailForLog(updated.email_normalized as string),
        status: "unsubscribed",
        frequency: input.frequency ?? "daily",
        criteria: input.criteria ?? createEmptyAlertCriteria(),
        notifyImmediate: Boolean(input.notifyImmediate),
        notifyDaily: Boolean(input.notifyDaily),
        notifyWeekly: Boolean(input.notifyWeekly),
        notifyDeadlines: Boolean(input.notifyDeadlines),
        notifyCompanyAlerts: Boolean(input.notifyCompanyAlerts),
        consentVersion: CONSENT_VERSION,
        verifiedAt: null,
      },
    };
  }

  return getSubscriptionManageView(input.token);
}

export async function unsubscribeByToken(
  rawToken: string
): Promise<ServiceOutcome<{ message: string }>> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: "Unsubscribe service is temporarily unavailable. Please try again shortly.",
    };
  }

  const { tokenPepper } = getNotificationSecurityConfig();
  const tokenHash = hashOpaqueToken(rawToken, tokenPepper);

  const { data: tokenRow } = await supabase
    .from("email_alert_verification_tokens")
    .select("subscription_id")
    .eq("token_hash", tokenHash)
    .in("purpose", ["unsubscribe", "manage"])
    .maybeSingle();

  let subscriptionId: string | null = (tokenRow?.subscription_id as string | undefined) ?? null;
  if (!subscriptionId) {
    const { data: direct } = await supabase
      .from("email_alert_subscriptions")
      .select("id")
      .or(`unsubscribe_token_hash.eq.${tokenHash},manage_token_hash.eq.${tokenHash}`)
      .maybeSingle();
    if (direct) subscriptionId = direct.id as string;
  }

  if (!subscriptionId) {
    return {
      ok: false,
      status: 400,
      error: "This unsubscribe link is invalid or already revoked.",
    };
  }

  const nowIso = new Date().toISOString();
  const { data: updated } = await supabase
    .from("email_alert_subscriptions")
    .update({
      status: "unsubscribed",
      unsubscribed_at: nowIso,
      manage_token_hash: null,
      updated_at: nowIso,
    })
    .eq("id", subscriptionId)
    .select("email_normalized")
    .maybeSingle();

  await supabase
    .from("email_alert_verification_tokens")
    .delete()
    .eq("subscription_id", subscriptionId)
    .eq("purpose", "manage");

  if (updated?.email_normalized) {
    const { data: existingSup } = await supabase
      .from("email_suppression_list")
      .select("reason")
      .eq("email_normalized", updated.email_normalized)
      .maybeSingle();
    if (
      !existingSup ||
      (existingSup.reason !== "hard_bounce" && existingSup.reason !== "complaint")
    ) {
      await supabase.from("email_suppression_list").upsert(
        {
          email_normalized: updated.email_normalized,
          reason: "unsubscribed",
          notes: "One-click unsubscribe (RFC 8058 / direct link)",
          updated_at: nowIso,
        },
        { onConflict: "email_normalized" }
      );
    }
  }

  return {
    ok: true,
    data: { message: "You have been unsubscribed immediately. No further alerts will be sent." },
  };
}

export function createSupabaseNotificationEngineStore(): NotificationEngineStore | null {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return null;

  return {
    async listActiveSubscriptions(): Promise<NotificationSubscriptionRecord[]> {
      const { data } = await supabase
        .from("email_alert_subscriptions")
        .select(
          "id, email_normalized, status, frequency, criteria_json, notify_immediate, notify_daily, notify_weekly, notify_deadlines, notify_company_alerts, followed_company_ids, verified_at"
        )
        .eq("status", "active")
        .not("verified_at", "is", null);

      return (data ?? []).map((row) => ({
        id: row.id as string,
        emailNormalized: row.email_normalized as string,
        status: row.status as AlertSubscriptionStatus,
        frequency: row.frequency as AlertFrequency,
        criteria: row.criteria_json as AlertCriteria,
        notifyImmediate: Boolean(row.notify_immediate),
        notifyDaily: Boolean(row.notify_daily),
        notifyWeekly: Boolean(row.notify_weekly),
        notifyDeadlines: Boolean(row.notify_deadlines),
        notifyCompanyAlerts: Boolean(row.notify_company_alerts),
        followedCompanyIds: Array.isArray(row.followed_company_ids)
          ? (row.followed_company_ids as string[])
          : [],
        verifiedAt: (row.verified_at as string | null) ?? null,
      }));
    },

    async isEmailSuppressed(emailNormalized: string): Promise<boolean> {
      const { data } = await supabase
        .from("email_suppression_list")
        .select("id")
        .eq("email_normalized", emailNormalized.toLowerCase())
        .maybeSingle();
      return Boolean(data);
    },

    async hasDeliveryDedupeKey(dedupeKey: string): Promise<boolean> {
      const { data } = await supabase
        .from("notification_delivery_events")
        .select("id")
        .eq("dedupe_key", dedupeKey)
        .in("status", ["sent", "skipped_suppressed"])
        .maybeSingle();
      return Boolean(data);
    },

    async recordDeliveryEvent(event: DeliveryEventWriteInput): Promise<void> {
      await supabase.from("notification_delivery_events").upsert(
        {
          subscription_id: event.subscriptionId,
          opportunity_id: event.opportunityId,
          digest_id: event.digestId,
          notification_type: event.notificationType,
          status: event.status,
          dedupe_key: event.dedupeKey,
          provider: event.provider,
          provider_message_id: event.providerMessageId ?? null,
          attempt_count: event.attemptCount,
          last_error: event.lastError ?? null,
          metadata_json: event.metadata ?? {},
          sent_at: event.sentAt ?? null,
        },
        { onConflict: "dedupe_key" }
      );
    },

    async getOrCreateDigest(
      digestType: "daily" | "weekly",
      periodKey: string
    ): Promise<{ digest: NotificationDigestRecord; alreadyExists: boolean }> {
      const { data: existing } = await supabase
        .from("notification_digests")
        .select("*")
        .eq("period_key", periodKey)
        .maybeSingle();

      if (existing) {
        return {
          alreadyExists: true,
          digest: {
            id: existing.id as string,
            digestType: existing.digest_type as "daily" | "weekly",
            periodKey: existing.period_key as string,
            status: existing.status as NotificationDigestRecord["status"],
            recipientCount: Number(existing.recipient_count),
            sentCount: Number(existing.sent_count),
            failedCount: Number(existing.failed_count),
            skippedCount: Number(existing.skipped_count),
            startedAt: existing.started_at as string,
            finishedAt: (existing.finished_at as string | null) ?? null,
          },
        };
      }

      const { data: created, error } = await supabase
        .from("notification_digests")
        .insert({ digest_type: digestType, period_key: periodKey, status: "running" })
        .select("*")
        .single();

      if (error || !created) {
        throw new Error("Could not initialize digest execution record.");
      }

      return {
        alreadyExists: false,
        digest: {
          id: created.id as string,
          digestType: created.digest_type as "daily" | "weekly",
          periodKey: created.period_key as string,
          status: created.status as NotificationDigestRecord["status"],
          recipientCount: 0,
          sentCount: 0,
          failedCount: 0,
          skippedCount: 0,
          startedAt: created.started_at as string,
          finishedAt: null,
        },
      };
    },

    async finalizeDigest(digestId, patch): Promise<void> {
      await supabase
        .from("notification_digests")
        .update({
          status: patch.status,
          recipient_count: patch.recipientCount,
          sent_count: patch.sentCount,
          failed_count: patch.failedCount,
          skipped_count: patch.skippedCount,
          finished_at: patch.finishedAt,
        })
        .eq("id", digestId);
    },

    async getActionUrlsForSubscription(subscriptionId: string) {
      const [{ rawToken: manageToken }, { rawToken: unsubToken }] = await Promise.all([
        issueOneTimeActionToken(subscriptionId, "manage", 24 * 30),
        issueOneTimeActionToken(subscriptionId, "unsubscribe", 24 * 60),
      ]);
      const base = siteConfig.url.replace(/\/+$/, "");
      return {
        manageUrl: `${base}/alerts/manage?token=${encodeURIComponent(manageToken)}`,
        unsubscribeUrl: `${base}/alerts/unsubscribe?token=${encodeURIComponent(unsubToken)}`,
      };
    },
  };
}
