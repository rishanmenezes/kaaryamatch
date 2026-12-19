import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { resolveDataMode } from "@/lib/env";

export const metadata: Metadata = {
  title: "Terms & Disclaimer",
  description: `Terms of use, verification disclaimer, and operator contact details for ${siteConfig.name}.`,
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  const { operator } = siteConfig;

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        Legal
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        Terms &amp; Disclaimer
      </h1>
      <p className="mt-2 text-xs text-foreground-subtle">
        Effective date / Last updated: {operator.legalLastUpdated} &middot;{" "}
        {siteConfig.name} is operated by {operator.name} &mdash;{" "}
        {operator.status.toLowerCase()}, {operator.country}.
      </p>

      <div className="mt-8 space-y-7 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            1. Operator &amp; informational index only
          </h2>
          <p className="mt-2">
            {siteConfig.name} is operated by{" "}
            <strong className="font-medium text-foreground">
              {operator.name}
            </strong>
            , an individual operator based in {operator.country} (not a registered
            company, LLP, or incorporated business). {siteConfig.name} functions
            solely as an informational discovery index for the Indian employment
            market. It is not a recruitment agency, employer, or placement
            guarantor, is not affiliated with listed employers or government
            recruitment authorities, and does not charge candidates to view or
            access job listings.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            2. Verify details on the official destination
          </h2>
          <p className="mt-2">
            Employers and recruitment authorities may modify eligibility rules,
            compensation, stipends, interview venues, reservation norms,
            corrigenda, or closing timestamps at any time. Always confirm final
            terms directly on the official application portal or government
            recruitment notification before applying or travelling to a walk-in
            venue.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            3. Source attribution &amp; external links
          </h2>
          <p className="mt-2">
            Listings aim to attribute their original source separately from the
            official employer application link. Third-party organization names,
            trademarks, logos, and official notices belong to their respective
            owners. {siteConfig.name} is not responsible for the availability,
            content, or privacy practices of external websites.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            4. Heuristic matching indicators
          </h2>
          <p className="mt-2">
            Smart eligibility indicators are transparent heuristic aids based
            strictly on disclosed criteria. They never guarantee shortlisting,
            interviews, ATS passage, or employment.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            5. Permitted use &amp; prohibited conduct
          </h2>
          <p className="mt-2">
            You may browse and use {siteConfig.name} for personal, lawful job
            discovery. You may not abuse rate limits, attempt unauthorized access
            to administrative routes, disrupt site operation, submit misleading
            or unlawful complaints, or scrape listing content in violation of
            applicable law or upstream source terms.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            6. Contact, corrections &amp; removal requests
          </h2>
          <p className="mt-2">
            For general enquiries, listing corrections, attribution updates,
            copyright notices, or removal requests, contact{" "}
            <strong className="font-medium text-foreground">
              {operator.name}
            </strong>{" "}
            at{" "}
            <a
              href={`mailto:${operator.contactEmail}`}
              className="font-medium text-accent hover:underline"
            >
              {operator.contactEmail}
            </a>
            . Complaints and grievance response commitments are set out in our{" "}
            <Link
              href="/privacy#grievance"
              className="font-medium text-accent hover:underline"
            >
              Privacy Policy &amp; Grievance Redressal section
            </Link>
            .
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            7. Changes &amp; legal note
          </h2>
          <p className="mt-2">
            These terms may be updated as {siteConfig.name} evolves; the latest
            version is reflected by the date at the top of this page. This
            document describes how the service operates and is not a claim of
            review or approval by legal counsel; formal limitation-of-liability,
            indemnity, intellectual-property, and jurisdiction clauses may be
            updated following review by qualified Indian legal counsel.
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
