import { isSafeExternalUrl } from "@/lib/utils";

export interface EmailOpportunityItem {
  title: string;
  companyName: string;
  locationText: string;
  employmentTypeLabel: string;
  compensationText: string;
  deadlineLabel?: string | null;
  url: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHref(url: string): string {
  return isSafeExternalUrl(url) ? escapeHtml(url) : "#";
}

function wrapEmailLayout(params: {
  siteName: string;
  heading: string;
  bodyHtml: string;
  manageUrl?: string;
  unsubscribeUrl?: string;
  footerReason: string;
}): string {
  const manageLink = params.manageUrl
    ? `<a href="${safeHref(params.manageUrl)}" style="color:#0f766e;text-decoration:underline;">Manage alert preferences</a>`
    : "";
  const unsubLink = params.unsubscribeUrl
    ? `<a href="${safeHref(params.unsubscribeUrl)}" style="color:#0f766e;text-decoration:underline;">Unsubscribe instantly</a>`
    : "";
  const footerLinks = [manageLink, unsubLink].filter(Boolean).join(" &nbsp;&middot;&nbsp; ");

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e4e4e7;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="padding:20px 24px;border-bottom:1px solid #e4e4e7;">
                <p style="margin:0;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#0f766e;">${escapeHtml(params.siteName)}</p>
                <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;color:#09090b;">${escapeHtml(params.heading)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 24px;font-size:14px;line-height:1.6;color:#27272a;">
                ${params.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:12px;line-height:1.5;color:#52525b;">
                <p style="margin:0 0 6px;">${escapeHtml(params.footerReason)}</p>
                ${footerLinks ? `<p style="margin:0;">${footerLinks}</p>` : ""}
                <p style="margin:8px 0 0;color:#71717a;">Always verify eligibility, dates, and compensation on the official employer destination before applying.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderOpportunityCardsHtml(items: EmailOpportunityItem[]): string {
  return items
    .map((item) => {
      const meta = [
        item.companyName,
        item.locationText,
        item.employmentTypeLabel,
        item.compensationText,
      ]
        .filter(Boolean)
        .map(escapeHtml)
        .join(" &middot; ");
      const deadline = item.deadlineLabel
        ? `<p style="margin:4px 0 0;font-size:12px;color:#b45309;">Deadline: ${escapeHtml(item.deadlineLabel)}</p>`
        : "";
      return `<div style="border:1px solid #e4e4e7;border-radius:8px;padding:12px 14px;margin-bottom:10px;">
  <a href="${safeHref(item.url)}" style="font-size:15px;font-weight:600;color:#09090b;text-decoration:none;">${escapeHtml(item.title)}</a>
  <p style="margin:4px 0 0;font-size:12px;color:#52525b;">${meta}</p>
  ${deadline}
</div>`;
    })
    .join("\n");
}

function renderOpportunityCardsText(items: EmailOpportunityItem[]): string {
  return items
    .map((item) => {
      const lines = [
        `- ${item.title} (${item.companyName})`,
        `  ${item.locationText} | ${item.employmentTypeLabel} | ${item.compensationText}`,
      ];
      if (item.deadlineLabel) lines.push(`  Deadline: ${item.deadlineLabel}`);
      if (isSafeExternalUrl(item.url)) lines.push(`  ${item.url}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function buildVerificationEmail(params: {
  siteName: string;
  verifyUrl: string;
  expiresInHours: number;
  summaryLines: string[];
}): RenderedEmail {
  const subject = `Confirm your ${params.siteName} job alert subscription`;
  const summaryHtml =
    params.summaryLines.length > 0
      ? `<ul style="margin:12px 0;padding-left:18px;">${params.summaryLines
          .map((line) => `<li>${escapeHtml(line)}</li>`)
          .join("")}</ul>`
      : "";
  const bodyHtml = `
    <p style="margin:0 0 12px;">You requested optional email job alerts from ${escapeHtml(params.siteName)}. No candidate account was created.</p>
    ${summaryHtml}
    <p style="margin:18px 0;">
      <a href="${safeHref(params.verifyUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#0f766e;color:#ffffff;font-weight:600;text-decoration:none;">Confirm email alerts</a>
    </p>
    <p style="margin:0;font-size:12px;color:#52525b;">This one-time verification link expires in ${params.expiresInHours} hours. If you did not request these alerts, you can safely ignore this email and no alerts will be sent.</p>
  `;
  const text = [
    `Confirm your ${params.siteName} job alert subscription`,
    "",
    "No candidate account was created. Click the one-time link below to activate your alerts:",
    params.verifyUrl,
    "",
    ...(params.summaryLines.length > 0 ? ["Selected filters:", ...params.summaryLines.map((l) => `- ${l}`), ""] : []),
    `This link expires in ${params.expiresInHours} hours. If you did not request this, ignore this email.`,
  ].join("\n");

  return {
    subject,
    text,
    html: wrapEmailLayout({
      siteName: params.siteName,
      heading: "Confirm your job alerts",
      bodyHtml,
      footerReason: "Sent because this email address requested optional double-opt-in job alerts.",
    }),
  };
}

export function buildOpportunityAlertEmail(params: {
  siteName: string;
  heading: string;
  subject: string;
  intro: string;
  items: EmailOpportunityItem[];
  manageUrl: string;
  unsubscribeUrl: string;
  footerReason: string;
}): RenderedEmail {
  const bodyHtml = `
    <p style="margin:0 0 14px;">${escapeHtml(params.intro)}</p>
    ${renderOpportunityCardsHtml(params.items)}
  `;
  const text = [
    params.heading,
    "",
    params.intro,
    "",
    renderOpportunityCardsText(params.items),
    "",
    `Manage preferences: ${params.manageUrl}`,
    `Unsubscribe instantly: ${params.unsubscribeUrl}`,
    "",
    params.footerReason,
  ].join("\n");

  return {
    subject: params.subject,
    text,
    html: wrapEmailLayout({
      siteName: params.siteName,
      heading: params.heading,
      bodyHtml,
      manageUrl: params.manageUrl,
      unsubscribeUrl: params.unsubscribeUrl,
      footerReason: params.footerReason,
    }),
  };
}

export function buildAdminTestEmail(params: {
  siteName: string;
  adminEmail: string;
  timestampIst: string;
  providerLabel: string;
}): RenderedEmail {
  const subject = `[Test] ${params.siteName} email alert delivery check`;
  const bodyHtml = `
    <p style="margin:0 0 12px;">This is an administrator-triggered test email from ${escapeHtml(params.siteName)}.</p>
    <p style="margin:0;font-size:13px;color:#52525b;">
      Recipient: ${escapeHtml(params.adminEmail)}<br/>
      Provider: ${escapeHtml(params.providerLabel)}<br/>
      Triggered: ${escapeHtml(params.timestampIst)}
    </p>
  `;
  const text = [
    `Administrator test email from ${params.siteName}.`,
    `Recipient: ${params.adminEmail}`,
    `Provider: ${params.providerLabel}`,
    `Triggered: ${params.timestampIst}`,
  ].join("\n");

  return {
    subject,
    text,
    html: wrapEmailLayout({
      siteName: params.siteName,
      heading: "Admin test email",
      bodyHtml,
      footerReason: "Sent exclusively to the authenticated administrator for delivery diagnostics.",
    }),
  };
}
