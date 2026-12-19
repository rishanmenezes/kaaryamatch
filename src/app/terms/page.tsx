import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { resolveDataMode } from "@/lib/env";

export const metadata: Metadata = {
  title: "Terms & Disclaimer",
  description: `Terms of use and verification disclaimer for ${siteConfig.name}.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        Legal
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        Terms &amp; Disclaimer
      </h1>
      <p className="mt-2 rounded-md border border-warning/40 bg-warning-soft/50 px-3 py-2 text-xs text-foreground">
        Pre-launch draft — review with qualified legal counsel and add official
        operator/contact details prior to public production launch.
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Information index only
          </h2>
          <p className="mt-2">
            {siteConfig.name} operates as an informational discovery index for
            the Indian employment market. We are not a recruitment agency,
            employer, or placement guarantor, and we never charge candidates to
            view or access job listings.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Verify details on the official destination
          </h2>
          <p className="mt-2">
            Employers and recruitment authorities may modify eligibility rules,
            stipends, interview venues, reservation norms, or closing timestamps
            at any time. Always confirm final terms directly on the official
            application portal or government recruitment notification before
            applying or travelling to a walk-in venue.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Heuristic matching &amp; career tools
          </h2>
          <p className="mt-2">
            Smart eligibility indicators and resume readiness checks are
            transparent heuristic aids based strictly on disclosed criteria. They
            never guarantee shortlisting, interviews, ATS passage, or employment.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Permitted use &amp; no unauthorized scraping
          </h2>
          <p className="mt-2">
            Users may not abuse rate limits, attempt unauthorized access to
            administrative routes, or scrape listing content in violation of
            applicable law or upstream source terms.
          </p>
        </section>

        {resolveDataMode() === "sample" ? (
          <section>
            <h2 className="text-lg font-semibold text-foreground">
              Sample preview records
            </h2>
            <p className="mt-2">
              When displaying illustrative preview records, all listed
              companies, roles, schedules, and{" "}
              <code className="font-mono">.example</code> links are clearly
              badged placeholders.
            </p>
          </section>
        ) : null}
      </div>
    </article>
  );
}
