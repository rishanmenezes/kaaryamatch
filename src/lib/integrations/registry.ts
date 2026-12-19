import "server-only";
import { getIntegrationProviderCredentials } from "@/lib/env";
import { greenhouseConnector } from "@/lib/integrations/adapters/greenhouse";
import { leverConnector } from "@/lib/integrations/adapters/lever";
import { ashbyConnector } from "@/lib/integrations/adapters/ashby";
import { smartRecruitersConnector } from "@/lib/integrations/adapters/smartrecruiters";
import { joobleIndiaConnector } from "@/lib/integrations/adapters/jooble-india";
import { adzunaIndiaConnector } from "@/lib/integrations/adapters/adzuna-india";
import type { JobSourceConnector } from "@/lib/integrations/types";
import type {
  ConnectorProvider,
  ProviderCredentialStatus,
} from "@/types/domain";

const CONNECTOR_REGISTRY: Partial<Record<ConnectorProvider, JobSourceConnector>> = {
  greenhouse: greenhouseConnector,
  lever: leverConnector,
  ashby: ashbyConnector,
  smartrecruiters: smartRecruitersConnector,
  jooble_india: joobleIndiaConnector,
  adzuna_india: adzunaIndiaConnector,
};

export function getConnector(provider: ConnectorProvider): JobSourceConnector | null {
  return CONNECTOR_REGISTRY[provider] ?? null;
}

/**
 * Returns non-secret server credential readiness across all providers.
 * Never returns API keys, prefixes, lengths, or token values.
 */
export function getProviderCredentialStatuses(): ProviderCredentialStatus[] {
  const creds = getIntegrationProviderCredentials();
  return [
    {
      provider: "greenhouse",
      configured: true,
      requiresCredentials: false,
      envHint: "No API key required (employer board token + opt-in confirmation)",
      note: "Unauthenticated GET on public boards; enable only with employer authorization.",
    },
    {
      provider: "lever",
      configured: true,
      requiresCredentials: false,
      envHint: "No API key required (employer slug + opt-in confirmation)",
      note: "Supports global and EU Lever hosts; external published postings only.",
    },
    {
      provider: "ashby",
      configured: true,
      requiresCredentials: false,
      envHint: "No API key required (board name + opt-in confirmation)",
      note: "Strictly filters isListed === true to exclude unlisted/unpublished roles.",
    },
    {
      provider: "smartrecruiters",
      configured: true,
      requiresCredentials: false,
      envHint: "Optional SMARTRECRUITERS_API_KEY (public postings require no key)",
      note: "Respects 10 req/s & 8 concurrent limits via X-RateLimit-* monitoring.",
    },
    {
      provider: "jooble_india",
      configured: Boolean(creds.joobleIndiaApiKey),
      requiresCredentials: true,
      envHint: "JOOBLE_API_KEY (in.jooble.org/api/about)",
      note: creds.joobleIndiaApiKey
        ? "Server-side key detected. Confirm regional terms before enabling."
        : "Awaiting credentials — free tier is 100 req/day UTC per country key.",
    },
    {
      provider: "adzuna_india",
      configured: Boolean(creds.adzunaIndiaAppId && creds.adzunaIndiaAppKey),
      requiresCredentials: true,
      envHint: "ADZUNA_APP_ID & ADZUNA_APP_KEY",
      note:
        creds.adzunaIndiaAppId && creds.adzunaIndiaAppKey
          ? "Server-side credentials detected. Paid license required after 14-day trial."
          : "Awaiting credentials & commercial license post-trial; requires adzuna.in attribution.",
    },
  ];
}
