/**
 * Safe server-side HTTP client for authorized provider APIs.
 * - Enforces HTTPS + explicit host allowlist (prevents SSRF).
 * - Bounded timeouts + bounded exponential backoff retries on 429/5xx.
 * - Parses X-RateLimit-* and Retry-After headers.
 * - Redacts secrets/API keys/tokens from all error messages and logs.
 */

export const ALLOWED_PROVIDER_HOSTS: ReadonlySet<string> = new Set([
  "boards-api.greenhouse.io",
  "api.lever.co",
  "api.eu.lever.co",
  "api.ashbyhq.com",
  "api.smartrecruiters.com",
  "in.jooble.org",
  "api.adzuna.com",
]);

export function sanitizeProviderError(
  message: string,
  secretsToRedact: Array<string | null | undefined> = []
): string {
  let out = message;
  for (const secret of secretsToRedact) {
    if (secret && secret.trim().length >= 4) {
      out = out.split(secret.trim()).join("[REDACTED]");
    }
  }
  // Redact common URL-embedded keys/tokens
  out = out
    .replace(/(\/api\/)[^/\s?"']+/gi, "$1[REDACTED]")
    .replace(/(app_key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(app_id=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(api[_-]?key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED]");
  return out.slice(0, 500);
}

export interface SafeFetchOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  secretsToRedact?: Array<string | null | undefined>;
  retryDelayBaseMs?: number;
}

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  json: unknown;
  requestsMade: number;
  rateLimitEvents: number;
  rateLimitRemaining: number | null;
  errorMessage: string | null;
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(5000, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.min(5000, Math.max(0, dateMs - Date.now()));
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function safeProviderFetchJson(
  urlString: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const secrets = options.secretsToRedact ?? [];
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlString);
  } catch {
    return {
      ok: false,
      status: 0,
      json: null,
      requestsMade: 0,
      rateLimitEvents: 0,
      rateLimitRemaining: null,
      errorMessage: "Invalid provider URL.",
    };
  }

  if (parsedUrl.protocol !== "https:") {
    return {
      ok: false,
      status: 0,
      json: null,
      requestsMade: 0,
      rateLimitEvents: 0,
      rateLimitRemaining: null,
      errorMessage: "Blocked non-HTTPS provider request.",
    };
  }

  if (!ALLOWED_PROVIDER_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    return {
      ok: false,
      status: 0,
      json: null,
      requestsMade: 0,
      rateLimitEvents: 0,
      rateLimitRemaining: null,
      errorMessage: `Host ${parsedUrl.hostname} is not on the authorized provider allowlist.`,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = Math.min(20000, Math.max(1000, options.timeoutMs ?? 10000));
  const maxRetries = Math.min(3, Math.max(0, options.maxRetries ?? 2));
  const retryDelayBaseMs = options.retryDelayBaseMs ?? 250;

  let requestsMade = 0;
  let rateLimitEvents = 0;
  let lastRemaining: number | null = null;
  let lastStatus = 0;
  let lastError = "Request failed.";

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    requestsMade += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(urlString, {
        method: options.method ?? "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "KaaryaMatch/1.0 (Authorized Source Sync)",
          ...(options.headers ?? {}),
        },
        body: options.body,
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      });

      lastStatus = response.status;

      const remainingHeader = response.headers.get("x-ratelimit-remaining");
      if (remainingHeader !== null) {
        const parsed = Number(remainingHeader);
        if (Number.isFinite(parsed)) lastRemaining = parsed;
      }

      if (response.status === 429) {
        rateLimitEvents += 1;
        lastError = `Rate limited (HTTP 429) by ${parsedUrl.hostname}.`;
        if (attempt < maxRetries) {
          const retryMs =
            parseRetryAfterMs(response.headers.get("retry-after")) ??
            Math.min(5000, retryDelayBaseMs * Math.pow(2, attempt));
          clearTimeout(timer);
          await sleep(retryMs);
          continue;
        }
        return {
          ok: false,
          status: 429,
          json: null,
          requestsMade,
          rateLimitEvents,
          rateLimitRemaining: lastRemaining,
          errorMessage: sanitizeProviderError(lastError, secrets),
        };
      }

      if (response.status >= 500 && response.status <= 504 && attempt < maxRetries) {
        lastError = `Upstream error (HTTP ${response.status}) from ${parsedUrl.hostname}.`;
        const retryMs = Math.min(5000, retryDelayBaseMs * Math.pow(2, attempt));
        clearTimeout(timer);
        await sleep(retryMs);
        continue;
      }

      if (!response.ok) {
        const label =
          response.status === 401 || response.status === 403
            ? `Authentication/access denied (HTTP ${response.status})`
            : response.status === 404
              ? `Board or endpoint not found (HTTP 404)`
              : `Provider returned HTTP ${response.status}`;
        return {
          ok: false,
          status: response.status,
          json: null,
          requestsMade,
          rateLimitEvents,
          rateLimitRemaining: lastRemaining,
          errorMessage: sanitizeProviderError(`${label} from ${parsedUrl.hostname}.`, secrets),
        };
      }

      const json = await response.json();
      return {
        ok: true,
        status: response.status,
        json,
        requestsMade,
        rateLimitEvents,
        rateLimitRemaining: lastRemaining,
        errorMessage: null,
      };
    } catch (err) {
      const isSyntaxError = err instanceof SyntaxError;
      const isAbort = err instanceof Error && err.name === "AbortError";
      lastError = isSyntaxError
        ? `Invalid JSON response from ${parsedUrl.hostname}.`
        : isAbort
          ? `Request timed out after ${timeoutMs}ms (${parsedUrl.hostname}).`
          : sanitizeProviderError(
              err instanceof Error ? err.message : "Network error contacting provider.",
              secrets
            );
      if (!isSyntaxError && attempt < maxRetries) {
        clearTimeout(timer);
        await sleep(Math.min(5000, retryDelayBaseMs * Math.pow(2, attempt)));
        continue;
      }
      return {
        ok: false,
        status: lastStatus,
        json: null,
        requestsMade,
        rateLimitEvents,
        rateLimitRemaining: lastRemaining,
        errorMessage: lastError,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: lastStatus,
    json: null,
    requestsMade,
    rateLimitEvents,
    rateLimitRemaining: lastRemaining,
    errorMessage: sanitizeProviderError(lastError, secrets),
  };
}
