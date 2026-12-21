import { ImageResponse } from "next/og";
import { getDataContext } from "@/lib/repositories";
import {
  employmentTypeLabels,
  formatCompensation,
  formatDateIST,
  getDeadlineUrgency,
  workModeLabels,
} from "@/lib/formatters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const alt = "KaaryaMatch Opportunity Preview";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function wrapText(text: string, maxChars: number, maxLines: number): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && candidate.length > maxChars) {
      lines.push(line);
      if (lines.length === maxLines) {
        lines[lines.length - 1] = `${line}…`;
        return lines.join("\n");
      }
      line = word;
    } else {
      line = candidate;
    }
  }

  if (line) lines.push(line);
  return lines.slice(0, maxLines).join("\n");
}

export default async function OpportunityOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const ctx = getDataContext();
  const detail = await ctx.opportunities.getBySlug(slug);

  if (!detail) {
    return new ImageResponse(
      (
        <div
          style={{
            height: "100%",
            width: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "68px 76px",
            background: "#080c14",
            color: "#f2f6fb",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        >
          <div style={{ display: "flex", fontSize: 38, fontWeight: 700 }}>
            <span>Kaarya</span>
            <span style={{ color: "#2dd4bf" }}>Match</span>
          </div>
          <div style={{ fontSize: 54, fontWeight: 700, letterSpacing: "-0.03em" }}>
            Opportunity unavailable
          </div>
          <div style={{ fontSize: 24, color: "#94a3b8" }}>
            This listing may have been removed or is not publicly published.
          </div>
        </div>
      ),
      size
    );
  }

  const { opportunity, company, locations } = detail;
  const isClosed =
    opportunity.status === "closed" ||
    opportunity.status === "expired" ||
    opportunity.status === "archived" ||
    getDeadlineUrgency(opportunity.applicationDeadline) === "past";

  const firstLoc = locations[0];
  const locationLabel =
    !firstLoc
      ? "India"
      : firstLoc.isRemoteProxy
        ? "Remote (India)"
        : locations.length === 1
          ? `${firstLoc.city}, ${firstLoc.state}`
          : locations
              .slice(0, 2)
              .map((l) => l.city)
              .join(", ");

  const compText =
    opportunity.compensation.kind === "undisclosed"
      ? null
      : formatCompensation(opportunity.compensation);
  const deadlineText = opportunity.applicationDeadline
    ? `Deadline ${formatDateIST(opportunity.applicationDeadline)}`
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 74px",
          background:
            "radial-gradient(circle at 86% 16%, rgba(20,184,166,0.20), transparent 44%), radial-gradient(circle at 12% 90%, rgba(6,182,212,0.14), transparent 45%), #080c14",
          color: "#f2f6fb",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="52" height="52" viewBox="0 0 64 64" fill="none">
              <rect x="2" y="2" width="60" height="60" rx="16" fill="#0D9488" />
              <rect x="17" y="15" width="8.5" height="34" rx="4.25" fill="#FFFFFF" />
              <path
                d="M29.5 32.5L43 17.5C44.5 15.8 47.1 15.7 48.7 17.2C50.3 18.7 50.4 21.3 48.9 22.9L36.5 36.6L29.5 32.5Z"
                fill="#FFFFFF"
              />
              <path
                d="M29.2 31.4L36.8 29.8L48.7 42.4C50.2 44 50.1 46.6 48.5 48.1C46.9 49.6 44.3 49.5 42.8 47.9L29.2 31.4Z"
                fill="#CCFBF1"
              />
            </svg>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 700, letterSpacing: "-0.03em" }}>
              <span>Kaarya</span>
              <span style={{ color: "#2dd4bf" }}>Match</span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <div
              style={{
                padding: "9px 18px",
                borderRadius: 999,
                border: "1px solid rgba(45,212,191,0.36)",
                background: "rgba(20,184,166,0.14)",
                color: "#99f6e4",
                fontSize: 19,
                fontWeight: 600,
              }}
            >
              {employmentTypeLabels[opportunity.employmentType]}
            </div>
            {isClosed ? (
              <div
                style={{
                  padding: "9px 18px",
                  borderRadius: 999,
                  border: "1px solid rgba(248,113,113,0.45)",
                  background: "rgba(239,68,68,0.18)",
                  color: "#fecaca",
                  fontSize: 19,
                  fontWeight: 600,
                }}
              >
                Closed
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            maxWidth: 1020,
          }}
        >
          <div
            style={{
              fontSize: 28,
              fontWeight: 600,
              color: "#5eead4",
              marginBottom: 14,
            }}
          >
            {truncate(company.name, 60)}
          </div>
          <div
            style={{
              fontSize: 56,
              lineHeight: 1.1,
              fontWeight: 700,
              letterSpacing: "-0.035em",
              whiteSpace: "pre-wrap",
            }}
          >
            {wrapText(opportunity.title, 30, 2)}
          </div>
          <div
            style={{
              marginTop: 22,
              fontSize: 24,
              lineHeight: 1.38,
              color: "#a2b1c6",
              whiteSpace: "pre-wrap",
            }}
          >
            {wrapText(opportunity.summary, 64, 2)}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(148,163,184,0.22)",
            paddingTop: 24,
            fontSize: 21,
            color: "#cbd5e1",
          }}
        >
          <div
            style={{
              display: "flex",
              flex: 1,
              minWidth: 0,
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <span>
              {locationLabel} · {workModeLabels[opportunity.workMode]}
            </span>
            {compText ? <span>{compText}</span> : null}
            {deadlineText ? <span>{deadlineText}</span> : null}
          </div>
          <div style={{ color: "#7c8fa9", fontSize: 19 }}>kaaryamatch.netlify.app</div>
        </div>
      </div>
    ),
    size
  );
}
