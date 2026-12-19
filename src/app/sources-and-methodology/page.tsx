import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Sources & Methodology",
  description: `How ${siteConfig.name} acquires, deduplicates, attributes, and verifies Indian job listings.`,
  alternates: { canonical: "/sources-and-methodology" },
};

export default function SourcesAndMethodologyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="font-mono text-xs uppercase tracking-wider text-accent">
        Data integrity
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        Sources & Methodology
      </h1>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Permitted acquisition channels only
          </h2>
          <p className="mt-2">
            {siteConfig.name} strictly prohibits unauthorized scraping or
            automated extraction from LinkedIn, Indeed, Glassdoor, Naukri, or
            Apna. Acquisition channels are restricted to:
          </p>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
            <li>Permitted public APIs with explicit usage rights.</li>
            <li>Authorized feeds and syndication endpoints.</li>
            <li>Licensed data providers.</li>
            <li>Direct employer career-page integrations.</li>
            <li>Manually curated and verified public recruitment notices.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Unified records with separate source attribution
          </h2>
          <p className="mt-2">
            When the same underlying opening appears across multiple permitted
            platforms, the data model stores one canonical opportunity record
            with multiple linked <code className="font-mono">SourceReference</code>{" "}
            entries. Source attribution links and the official employer
            application destination remain distinct and clearly labelled.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            No fabricated details
          </h2>
          <p className="mt-2">
            Missing fields—such as undisclosed CTC, stipends, graduation batch
            windows, vacancy counts, or rolling deadlines—are rendered honestly
            as &ldquo;Not disclosed&rdquo; or &ldquo;Not specified&rdquo;. In
            local development previews without a live database, sample records
            are visibly badged as fictional fixtures using RFC 2606{" "}
            <code className="font-mono">.example</code> URLs.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Timestamps
          </h2>
          <p className="mt-2">
            Every opportunity distinguishes between{" "}
            <strong className="font-medium text-foreground">
              First discovered
            </strong>{" "}
            (when the record entered our index) and{" "}
            <strong className="font-medium text-foreground">
              Last verified
            </strong>{" "}
            (when its status and link were most recently checked). All dates and
            deadlines display in Indian Standard Time (IST).
          </p>
        </section>
      </div>
    </article>
  );
}
