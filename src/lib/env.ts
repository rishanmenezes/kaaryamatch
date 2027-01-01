import "server-only";
import type { DataSourceMode } from "@/types/domain";

/**
 * Server-only environment resolver.
 * Never import this module into Client Components.
 */
export function resolveDataMode(): DataSourceMode {
  const configured = process.env.DATA_MODE?.trim().toLowerCase();
  if (configured === "live") return "live";
  if (configured === "empty") return "empty";
  if (configured === "supabase") {
    return getSupabasePublicConfig() ? "supabase" : "empty";
  }
  return getSupabasePublicConfig() ? "supabase" : "live";
}

export function isAdminAuthEnabled(): boolean {
  return process.env.ADMIN_AUTH_ENABLED?.trim().toLowerCase() === "true";
}

export function getAdminEmailAllowlist(): string[] {
  const raw = process.env.ADMIN_EMAIL_ALLOWLIST?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function getSupabasePublicConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function getSupabaseServiceConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export interface SupabaseConfigStatus {
  hasPublicUrl: boolean;
  hasAnonKey: boolean;
  hasServiceRoleKey: boolean;
  adminAuthEnabled: boolean;
  isPublicReady: boolean;
  isAdminReady: boolean;
  dataMode: DataSourceMode;
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const hasPublicUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim());
  const hasAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const adminAuthEnabled = isAdminAuthEnabled();
  const isPublicReady = hasPublicUrl && hasAnonKey;

  return {
    hasPublicUrl,
    hasAnonKey,
    hasServiceRoleKey,
    adminAuthEnabled,
    isPublicReady,
    isAdminReady: isPublicReady && adminAuthEnabled,
    dataMode: resolveDataMode(),
  };
}

export interface AiExtractionConfig {
  provider: "openai_compatible" | "heuristic";
  apiKey: string | null;
  model: string | null;
  baseUrl: string | null;
}

const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * Resolves optional server-only AI extraction credentials (Groq / OpenAI-compatible).
 * Never throws when unset — callers gracefully fall back to deterministic
 * heuristic extraction while keeping all manual curation workflows active.
 * Never forwards an OpenAI key to Groq unless explicitly configured.
 */
export function getAiExtractionConfig(): AiExtractionConfig {
  const requested = process.env.AI_EXTRACTION_PROVIDER?.trim().toLowerCase();
  const groqKey = process.env.GROQ_API_KEY?.trim() || null;
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || null;
  const openaiBase = process.env.OPENAI_BASE_URL?.trim() || null;

  if (requested === "heuristic" || requested === "none") {
    return { provider: "heuristic", apiKey: null, model: null, baseUrl: null };
  }

  if (groqKey && (requested === "groq" || !openaiKey)) {
    return {
      provider: "openai_compatible",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || process.env.OPENAI_MODEL?.trim() || DEFAULT_GROQ_MODEL,
      baseUrl: DEFAULT_GROQ_BASE_URL,
    };
  }

  if (openaiKey) {
    const baseUrl =
      openaiBase ||
      (openaiKey.startsWith("gsk_") ? DEFAULT_GROQ_BASE_URL : DEFAULT_OPENAI_BASE_URL);
    const isGroq = /groq\.com/i.test(baseUrl);
    return {
      provider: "openai_compatible",
      apiKey: openaiKey,
      model:
        process.env.OPENAI_MODEL?.trim() ||
        (isGroq ? DEFAULT_GROQ_MODEL : "gpt-4o-mini"),
      baseUrl,
    };
  }

  return { provider: "heuristic", apiKey: null, model: null, baseUrl: null };
}

export interface IntegrationProviderCredentials {
  joobleIndiaApiKey: string | null;
  adzunaIndiaAppId: string | null;
  adzunaIndiaAppKey: string | null;
  smartRecruitersApiKey: string | null;
  hasCronSecret: boolean;
}

/**
 * Resolves server-only credentials for authorized third-party job APIs.
 * Never returns raw secrets to client components or logs.
 */
export function getIntegrationProviderCredentials(): IntegrationProviderCredentials {
  return {
    joobleIndiaApiKey: process.env.JOOBLE_API_KEY?.trim() || null,
    adzunaIndiaAppId: process.env.ADZUNA_APP_ID?.trim() || null,
    adzunaIndiaAppKey: process.env.ADZUNA_APP_KEY?.trim() || null,
    smartRecruitersApiKey: process.env.SMARTRECRUITERS_API_KEY?.trim() || null,
    hasCronSecret: Boolean(process.env.INTEGRATION_CRON_SECRET?.trim()),
  };
}

export interface EmailProviderConfig {
  provider: "resend" | "unconfigured";
  resendApiKey: string | null;
  from: string | null;
  replyTo: string | null;
  isLiveReady: boolean;
}

/**
 * Resolves server-only email delivery configuration (Milestone 7).
 * Never exposes API keys to client bundles or logs.
 */
export function getEmailProviderConfig(): EmailProviderConfig {
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || null;
  const from = process.env.EMAIL_FROM?.trim() || null;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || null;
  const isLiveReady = Boolean(resendApiKey && from);
  return {
    provider: isLiveReady ? "resend" : "unconfigured",
    resendApiKey,
    from,
    replyTo,
    isLiveReady,
  };
}

export interface NotificationSecurityConfig {
  tokenPepper: string | null;
  cronSecret: string | null;
  hasCronSecret: boolean;
  hasServiceRoleKey: boolean;
}

export function getNotificationSecurityConfig(): NotificationSecurityConfig {
  const tokenPepper = process.env.EMAIL_TOKEN_PEPPER?.trim() || null;
  const cronSecret = process.env.NOTIFICATION_CRON_SECRET?.trim() || null;
  return {
    tokenPepper,
    cronSecret,
    hasCronSecret: Boolean(cronSecret),
    hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
  };
}
