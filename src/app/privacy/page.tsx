import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy, actual data practices, third-party infrastructure disclosures, and Grievance Redressal contact for ${siteConfig.name}.`,
  alternates: { canonical: "/privacy" },
  openGraph: {
    url: "/privacy",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "KaaryaMatch",
      },
    ],
  },
};

export default function PrivacyPage() {
  const { operator } = siteConfig;

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        Legal &amp; Privacy
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        Privacy Policy
      </h1>
      <p className="mt-2 text-xs text-foreground-subtle">
        Effective date / Last updated: {operator.legalLastUpdated} &middot;{" "}
        {siteConfig.name} is operated by {operator.name} &mdash;{" "}
        {operator.status.toLowerCase()}, {operator.country}.
      </p>

      <div className="mt-8 space-y-7 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            1. Operator details &amp; scope
          </h2>
          <p className="mt-2">
            {siteConfig.name} is an informational job-discovery website for India
            operated personally by{" "}
            <strong className="font-medium text-foreground">
              {operator.name}
            </strong>
            , an individual operator based in {operator.country}. {siteConfig.name}{" "}
            is not a registered company, partnership, LLP, or incorporated business.
          </p>
          <p className="mt-2">
            Public contact email:{" "}
            <a
              href={`mailto:${operator.contactEmail}`}
              className="font-medium text-accent hover:underline"
            >
              {operator.contactEmail}
            </a>
            . This policy describes the actual data practices of the current live
            website and distinguishes active services from optional features that
            remain disabled.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            2. No candidate accounts or mandatory registration
          </h2>
          <p className="mt-2">
            {siteConfig.name} does not offer public candidate registration, login,
            or candidate profile accounts. Browsing job listings, searching,
            saving items locally, and running eligibility checks do not require
            an account or email address.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            3. Browser-local storage (stays on your device)
          </h2>
          <p className="mt-2">
            The following optional features store data in your browser&rsquo;s{" "}
            <code className="font-mono text-xs">localStorage</code> so they work
            without an account. You can clear or modify this data anytime through
            your browser settings or the{" "}
            <Link href="/saved" className="font-medium text-accent hover:underline">
              Saved Hub
            </Link>
            :
          </p>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
            <li>
              <code className="font-mono text-xs">theme</code>: light, dark, or
              system appearance preference.
            </li>
            <li>
              <code className="font-mono text-xs">
                kaaryamatch.candidate_preferences.v1
              </code>
              : optional My Fit preferences (such as degree, branch, graduation
              batch, skills, work mode, and optional academic score or backlog
              status).
            </li>
            <li>
              <code className="font-mono text-xs">
                kaaryamatch.saved_opportunities.v1
              </code>
              : bookmarked job snapshots.
            </li>
            <li>
              <code className="font-mono text-xs">
                kaaryamatch.saved_searches.v1
              </code>
              : named public search filters (excluding private candidate profile
              attributes).
            </li>
            <li>
              <code className="font-mono text-xs">
                kaaryamatch.recently_viewed.v1
              </code>
              : up to 20 recently viewed job summaries.
            </li>
            <li>
              <code className="font-mono text-xs">
                kaaryamatch.followed_companies.v1
              </code>
              : followed company identifiers.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            4. Server-side requests, matching &amp; saved-hub hydration
          </h2>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-foreground">
                Smart Matching (<code className="font-mono text-xs">POST /api/opportunities/match</code>):
              </strong>{" "}
              When you trigger full-catalog personalized matching, your selected
              preferences are sent in the HTTP{" "}
              <code className="font-mono text-xs">POST</code> request body (not in
              URL query parameters). When search filters are active, only public
              search filters are sent to the PostgreSQL search function; private
              fields such as college name, academic score, and backlog status are
              evaluated inside serverless memory for that single response. The
              endpoint sends{" "}
              <code className="font-mono text-xs">
                Cache-Control: private, no-store, max-age=0
              </code>
              , writes no candidate profile rows to the database, does not send
              preferences to Groq, and application code does not log the request
              body.
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Saved Hub status checks (<code className="font-mono text-xs">POST /api/engagement/hydrate</code>):
              </strong>{" "}
              When you open the Saved Hub, up to 25 saved or viewed job slugs, 15
              followed company slugs, and 10 public saved-search filter objects
              are sent to check current published status and counts. They are not
              stored in the database.
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Nearby opportunity search (<code className="font-mono text-xs">POST /api/opportunities/nearby</code> &amp;{" "}
                <code className="font-mono text-xs">POST /api/location/resolve</code>):
              </strong>{" "}
              Browser geolocation is requested only when you explicitly click
              &ldquo;Use my current location&rdquo;. Coordinates are held in
              temporary browser memory for the active search and sent in the{" "}
              <code className="font-mono text-xs">POST</code> request body only to
              compute nearby matches with{" "}
              <code className="font-mono text-xs">
                Cache-Control: private, no-store, max-age=0
              </code>
              . They are not stored in Supabase,{" "}
              <code className="font-mono text-xs">localStorage</code>,{" "}
              <code className="font-mono text-xs">sessionStorage</code>, cookies,
              or URL query parameters, are not logged by application code, and are
              never sent to Groq or OpenStreetMap. Manual lookups for major
              Indian cities are resolved locally from a built-in city list with
              zero external requests. External lookups for unlisted localities
              or PIN codes via OpenStreetMap Nominatim remain disabled unless
              shared application-wide rate limiting and caching are active; when
              enabled, only the submitted query text (never GPS coordinates or
              personal identifiers) is sent.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            5. Cookies, analytics &amp; technical logs
          </h2>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-foreground">
                Cookies:
              </strong>{" "}
              Public browsing routes do not set authentication or advertising
              cookies from {siteConfig.name} application code. Strictly necessary{" "}
              <code className="font-mono text-xs">HttpOnly</code>,{" "}
              <code className="font-mono text-xs">SameSite=Lax</code> session
              cookies (with <code className="font-mono text-xs">Secure</code>{" "}
              enabled in production) are used exclusively on private{" "}
              <code className="font-mono text-xs">/admin/*</code> routes for
              authorized administrator login and MFA.
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Analytics &amp; fonts:
              </strong>{" "}
              {siteConfig.name} does not load third-party advertising trackers or
              website analytics SDKs (such as Google Analytics, PostHog, Sentry,
              or Plausible). Interface fonts are self-hosted with the site rather
              than fetched from Google Fonts.
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Server, error &amp; infrastructure logs:
              </strong>{" "}
              Our hosting provider (Netlify) and database provider (Supabase)
              automatically process standard technical request metadata (such as
              IP address, user-agent, timestamps, and URLs) as part of normal web
              delivery, security, and edge/serverless function operation under
              their own infrastructure policies and retention windows. In addition,
              application error boundaries and database read helpers write generic
              error codes or digests via standard server error logging when a
              failure occurs.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            6. Active third-party providers vs. disabled optional services
          </h2>
          <p className="mt-2">
            Only the following third-party providers are active in production
            today:
          </p>
          <ul className="mt-2.5 list-disc space-y-2 pl-5">
            <li>
              <strong className="font-medium text-foreground">Netlify</strong>{" "}
              (website hosting, edge delivery, redirects, and Next.js serverless
              functions, with functions running in the United States,{" "}
              <code className="font-mono text-xs">us-east-2</code>).
            </li>
            <li>
              <strong className="font-medium text-foreground">Supabase</strong>{" "}
              (production PostgreSQL database and private administrator
              authentication, hosted in the Mumbai region, India).
            </li>
            <li>
              <strong className="font-medium text-foreground">Groq</strong>{" "}
              (used{" "}
              <strong className="font-medium text-foreground">
                exclusively within the private administrator curation workflow
              </strong>{" "}
              at <code className="font-mono text-xs">/admin/intake</code> to
              extract structured fields from manually pasted job descriptions).{" "}
              Candidate preferences, saved jobs, and public matching requests are
              not sent to Groq.
            </li>
          </ul>
          <p className="mt-3">
            <strong className="font-medium text-foreground">
              Optional services currently disabled:
            </strong>{" "}
            Optional email job alerts (including Resend email delivery, scheduled
            notification processing, and database-backed IP/email rate limiting
            for alert sign-ups) are{" "}
            <strong className="font-medium text-foreground">disabled</strong> in
            production. Alert subscription endpoints fail closed (returning{" "}
            <code className="font-mono text-xs">503</code>) without storing email
            addresses or IP addresses. Optional external job-source API
            integrations (such as Jooble or Adzuna) are also not enabled. If any
            optional service is activated in the future, this Privacy Policy will
            be updated accordingly before relying on it.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            7. External links &amp; third-party images
          </h2>
          <p className="mt-2">
            Opportunity listings link directly to official employer portals,
            government recruitment notices, and permitted source pages. When you
            leave {siteConfig.name}, those websites operate independently under
            their own terms and privacy policies. Where a listing includes a logo
            hosted on an external HTTPS origin, your browser contacts that host
            directly to load the image (standard HTTP request metadata applies).
          </p>
        </section>

        <section
          id="grievance"
          className="scroll-mt-24 rounded-xl border border-accent-border bg-accent-soft/40 p-5"
        >
          <h2 className="text-lg font-semibold text-foreground">
            8. Grievance Officer &amp; Grievance Redressal
          </h2>
          <p className="mt-2">
            To submit a complaint, privacy concern, listing-correction request,
            attribution issue, or removal request, contact the Grievance Officer:
          </p>
          <dl className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-medium uppercase tracking-wider text-foreground-subtle">
                Grievance Officer
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground">
                {operator.grievanceOfficerName}
              </dd>
              <dd className="mt-0.5 text-[11px] text-foreground-muted">
                {operator.status}, {operator.country}
              </dd>
            </div>
            <div>
              <dt className="font-medium uppercase tracking-wider text-foreground-subtle">
                Email
              </dt>
              <dd className="mt-0.5 text-sm font-semibold">
                <a
                  href={`mailto:${operator.grievanceEmail}?subject=${encodeURIComponent(
                    `${siteConfig.name} — Grievance / Listing Notice`
                  )}`}
                  className="text-accent hover:underline"
                >
                  {operator.grievanceEmail}
                </a>
              </dd>
            </div>
          </dl>
          <p className="mt-3">
            When writing, please include:
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>Your name and a contact email address for our reply.</li>
            <li>A clear description of your complaint or request.</li>
            <li>
              The relevant {siteConfig.name} URL or listing reference, where
              applicable.
            </li>
            <li>
              Any supporting details, official notice link, or evidence that helps
              verify the request, where appropriate.
            </li>
          </ul>
          <p className="mt-3">
            <strong className="font-medium text-foreground">
              Voluntary response commitment:
            </strong>{" "}
            {operator.name} commits to acknowledging complaints within{" "}
            <strong className="font-medium text-foreground">24 hours</strong>,
            aiming to resolve general complaints within{" "}
            <strong className="font-medium text-foreground">7 days</strong>, and
            observing any shorter statutory deadline that applies (including
            shorter removal windows such as 36 hours or 2 hours for specific
            categories under the Information Technology (Intermediary Guidelines
            and Digital Media Ethics Code) Rules, 2021, as updated on 10 February
            2026, where applicable).
          </p>
          <p className="mt-2 text-xs text-foreground-subtle">
            Official reference:{" "}
            <a
              href="https://www.meity.gov.in/static/uploads/2026/02/550681ab908f8afb135b0ad42816a1c9.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              MeitY IT (Intermediary Guidelines and Digital Media Ethics Code)
              Amendment Rules, 2026 (PDF)
            </a>
            . Publishing this voluntary grievance channel does not constitute a
            legal determination, statutory exemption claim, or representation of{" "}
            {siteConfig.name}&rsquo;s legal classification under the IT Act, 2000
            or its rules; platform classification should be reviewed by qualified
            Indian legal counsel.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            9. Indian privacy law status (DPDP Act, 2023 &amp; DPDP Rules, 2025)
          </h2>
          <p className="mt-2">
            India&rsquo;s Digital Personal Data Protection Act, 2023 and the Digital
            Personal Data Protection Rules, 2025 (notified under{" "}
            <code className="font-mono text-xs">G.S.R. 846(E)</code>, dated 13
            November 2025) take effect in phases under Rule 1:
          </p>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
            <li>
              <strong className="font-medium text-foreground">
                In force since 13 November 2025:
              </strong>{" "}
              Rules 1, 2, and 17–21 (preliminary provisions, definitions, and the
              establishment and functioning of the Data Protection Board of
              India).
            </li>
            <li>
              <strong className="font-medium text-foreground">
                In force since 13 November 2026:
              </strong>{" "}
              Rule 4 (registration and framework for Consent Managers).
            </li>
            <li>
              <strong className="font-medium text-foreground">
                Scheduled to take effect 13 May 2027:
              </strong>{" "}
              Rules 3, 5–16, 22, and 23 (core substantive obligations for Data
              Fiduciaries, including detailed notice and consent rules, reasonable
              security safeguards, data breach notification, retention and erasure
              limits, children&rsquo;s personal data provisions, Data Principal
              rights procedures, cross-border transfer rules, and Board inquiry
              and penalty provisions).
            </li>
          </ul>
          <p className="mt-2">
            Because {siteConfig.name} currently operates without candidate
            accounts or active email subscriptions, we do not offer automated
            self-service account-data portals. For any question about personal
            data or this policy, email{" "}
            <a
              href={`mailto:${operator.contactEmail}`}
              className="font-medium text-accent hover:underline"
            >
              {operator.contactEmail}
            </a>
            . Before 13 May 2027 — and prior to enabling optional email alerts or
            any new feature that collects personal data — formal retention
            schedules, children&rsquo;s-data applicability, cross-border hosting
            disclosures, multilingual notice obligations, and legal classification
            will require review by qualified Indian legal counsel.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            10. Updates to this policy
          </h2>
          <p className="mt-2">
            If {siteConfig.name} changes its data practices, adds active
            third-party processors, or enables optional email alerts, we will
            update this page and revise the effective date above. This policy has
            not been certified or endorsed as formal legal advice.
          </p>
        </section>
      </div>
    </article>
  );
}
