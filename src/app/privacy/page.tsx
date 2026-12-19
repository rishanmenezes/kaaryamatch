import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy, local-storage, resume-processing, and optional email alert disclosures for ${siteConfig.name}.`,
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        Legal &amp; Privacy
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        Privacy Policy
      </h1>
      <p className="mt-2 rounded-md border border-warning/40 bg-warning-soft/50 px-3 py-2 text-xs text-foreground">
        Pre-launch draft — requires review by qualified Indian legal counsel and
        publication of an official grievance officer contact before public
        production launch.
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            1. No candidate accounts or mandatory data collection
          </h2>
          <p className="mt-2">
            {siteConfig.name} does not offer or require public candidate
            registration, login, or candidate profile tables. All job discovery,
            eligibility checks, and career tools work without creating an account
            or sharing an email address.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            2. Browser-local storage (stays on your device)
          </h2>
          <p className="mt-2">
            The following optional features save data solely in your browser&rsquo;s{" "}
            <code className="font-mono">localStorage</code> and can be edited or
            deleted anytime from your browser or the{" "}
            <Link href="/saved" className="font-medium text-accent hover:underline">
              Saved Hub
            </Link>
            :
          </p>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
            <li>Theme preference (light, dark, or system).</li>
            <li>
              <code className="font-mono">kaaryamatch.candidate_preferences.v1</code>:
              optional My Fit preferences (degree, branch, batch, skills, work mode,
              optional academic score/backlog status).
            </li>
            <li>
              <code className="font-mono">kaaryamatch.saved_opportunities.v1</code>:
              bookmarked job snapshots.
            </li>
            <li>
              <code className="font-mono">kaaryamatch.saved_searches.v1</code>: named
              public search filters (private candidate preferences are excluded).
            </li>
            <li>
              <code className="font-mono">kaaryamatch.recently_viewed.v1</code>: up to 20
              recently viewed job summaries.
            </li>
            <li>
              <code className="font-mono">kaaryamatch.followed_companies.v1</code>:
              followed company identifiers.
            </li>
            <li>
              <code className="font-mono">kaaryamatch.readiness_checklist.v1</code>:
              application readiness checklist progress.
            </li>
          </ul>
          <p className="mt-2">
            When you trigger full-catalog personalized matching, preferences are
            sent in an ephemeral <code className="font-mono">POST</code> request
            strictly for that response, never placed in URLs, never cached in
            shared caches, never logged, and never persisted to the database.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            3. Resume analysis &amp; ephemeral extraction
          </h2>
          <p className="mt-2">
            Resume text pasted into Career Tools is analyzed locally inside your
            browser. If you choose to upload a PDF or DOCX file for text
            extraction, it is parsed strictly in memory solely to return plain
            text to your browser — uploaded files and parsed contents are never
            written to disk, never stored in our database, and never shared with
            external AI services.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            4. Optional email job alerts &amp; consent withdrawal
          </h2>
          <p className="mt-2">
            Email job alerts are strictly optional and disabled until configured
            with a verified sending domain. When enabled, subscriptions require
            explicit, unbundled opt-in consent and double opt-in verification via
            a hashed, one-time expiring token. Only your email address and public
            job filter criteria are stored — never college names, CGPA/percentage,
            backlogs, or resume contents.
          </p>
          <p className="mt-2">
            Every alert email includes a preference-management link and an
            instant one-click unsubscribe link (RFC 8058) requiring no login.
            Unsubscribed, bounced, or complained addresses are placed on a
            minimal suppression list solely to ensure they are not emailed again.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            5. Processors &amp; external destinations
          </h2>
          <p className="mt-2">
            Infrastructure processors may include Supabase (PostgreSQL hosting
            and private administrator authentication), our selected web hosting
            provider, and — only once explicitly activated — Resend for email
            delivery. Optional AI extraction operates strictly within the private
            administrator curation workflow on manually pasted job descriptions,
            never on candidate data. When you click out to an employer portal or
            external source, that site&rsquo;s own privacy policy governs your visit.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            6. Indian privacy framework (DPDP Act, 2023)
          </h2>
          <p className="mt-2">
            India&rsquo;s Digital Personal Data Protection Act, 2023 and the DPDP
            Rules, 2025 (notified November 14, 2025) are enforced in phases, with
            the Consent Manager framework effective November 13, 2026 and full
            fiduciary obligations taking effect May 13, 2027. Final retention
            periods, data principal rights workflows, multilingual notices, and
            official grievance officer contact details must be finalized and
            reviewed with legal counsel prior to public commercial launch.
          </p>
        </section>
      </div>
    </article>
  );
}
