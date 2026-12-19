export interface EmailSendRequest {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Optional RFC 8058 one-click unsubscribe HTTPS URL */
  unsubscribeUrl?: string;
  /** Optional idempotency key passed to providers that support it (e.g., Resend) */
  idempotencyKey?: string;
}

export type EmailSendResult =
  | {
      ok: true;
      mode: "live";
      provider: string;
      messageId: string;
    }
  | {
      ok: true;
      mode: "test_mode";
      provider: "mock";
      messageId: string;
      reason: string;
    }
  | {
      ok: false;
      provider: string;
      retryable: boolean;
      error: string;
    };

export interface EmailProvider {
  readonly name: string;
  readonly isLiveConfigured: boolean;
  send(request: EmailSendRequest): Promise<EmailSendResult>;
}

export interface ResendProviderOptions {
  apiKey: string;
  from: string;
  replyTo?: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Strips any accidental secrets/tokens before persisting provider error text.
 */
export function sanitizeEmailError(message: string): string {
  return message
    .replaceAll(/re_[A-Za-z0-9_]+/g, "[redacted]")
    .replaceAll(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .slice(0, 480);
}

/**
 * Resend REST API email provider (zero external SDK dependency).
 * Requires verified custom domain DNS (DKIM/SPF/DMARC) in Resend.
 * Adds RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post` headers when provided.
 */
export function createResendEmailProvider(options: ResendProviderOptions): EmailProvider {
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;

  return {
    name: "resend",
    isLiveConfigured: Boolean(options.apiKey && options.from),
    async send(request: EmailSendRequest): Promise<EmailSendResult> {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      };
      if (request.idempotencyKey) {
        headers["Idempotency-Key"] = request.idempotencyKey.slice(0, 250);
      }

      const customEmailHeaders: Record<string, string> = {};
      if (request.unsubscribeUrl) {
        customEmailHeaders["List-Unsubscribe"] = `<${request.unsubscribeUrl}>`;
        customEmailHeaders["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
      }

      const body: Record<string, unknown> = {
        from: options.from,
        to: [request.to],
        subject: request.subject,
        html: request.html,
        text: request.text,
      };
      if (options.replyTo) body.reply_to = options.replyTo;
      if (Object.keys(customEmailHeaders).length > 0) body.headers = customEmailHeaders;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchFn("https://api.resend.com/emails", {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!response.ok) {
          const text = await response.text().catch(() => "");
          const retryable = response.status === 429 || response.status >= 500;
          return {
            ok: false,
            provider: "resend",
            retryable,
            error: sanitizeEmailError(
              `Resend returned HTTP ${response.status}${text ? `: ${text.slice(0, 180)}` : ""}`
            ),
          };
        }

        const data = (await response.json().catch(() => ({}))) as { id?: string };
        return {
          ok: true,
          mode: "live",
          provider: "resend",
          messageId: typeof data.id === "string" && data.id ? data.id : "resend-accepted",
        };
      } catch (err) {
        const raw = err instanceof Error ? err.message : "Network error sending email";
        return {
          ok: false,
          provider: "resend",
          retryable: true,
          error: sanitizeEmailError(raw),
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Safe unconfigured/test-mode provider.
 * Explicitly reports `mode: "test_mode"` so callers NEVER falsely claim a live
 * email was delivered when provider credentials are absent.
 */
export function createMockEmailProvider(
  captured?: Array<EmailSendRequest & { mockId: string }>
): EmailProvider {
  let seq = 0;
  return {
    name: "mock",
    isLiveConfigured: false,
    async send(request: EmailSendRequest): Promise<EmailSendResult> {
      seq += 1;
      const mockId = `mock-${seq}`;
      if (captured) {
        captured.push({ ...request, mockId });
      }
      return {
        ok: true,
        mode: "test_mode",
        provider: "mock",
        messageId: mockId,
        reason: "Live email provider is not configured (RESEND_API_KEY / EMAIL_FROM missing).",
      };
    },
  };
}
