import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Sources & Methodology",
  description: `How ${siteConfig.name} acquires, deduplicates, attributes, and verifies Indian job listings.`,
  alternates: { canonical: "/sources-and-methodology" },
  openGraph: {
    url: "/sources-and-methodology",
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
            automated extraction from LinkedIn, Indeed, Glassdoor, Naukri, Apna,
            Foundit, or Internshala. Acquisition channels are restricted to:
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
            platforms, we store one unified opportunity record with separate
            attributed source links. Source attribution links and the official
            employer application destination remain distinct and clearly labelled.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            No fabricated details
          </h2>
          <p className="mt-2">
            Missing fields—such as undisclosed CTC, stipends, graduation batch
            windows, vacancy counts, or rolling deadlines—are rendered honestly
            as &ldquo;Not disclosed&rdquo; or &ldquo;Not specified&rdquo;. We
            never invent salaries, deadlines, or eligibility criteria.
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

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Location data &amp; geocoding attribution
          </h2>
          <p className="mt-2">
            Nearby discovery uses confirmed workplace coordinates when available
            and clearly labels approximate distances derived from city centres,
            localities, or postal areas. Missing coordinates are never
            fabricated. Manual lookups for 56 major Indian cities use our
            built-in approximate city-centre reference without external calls.
            External lookups for unlisted localities or PIN codes via{" "}
            <a
              href="https://nominatim.openstreetmap.org"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-accent hover:underline"
            >
              OpenStreetMap Nominatim
            </a>{" "}
            remain disabled unless shared database-backed rate limiting and
            caching are active (&copy; OpenStreetMap contributors, ODbL).
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Corrections &amp; removal requests
          </h2>
          <p className="mt-2">
            Employers, recruitment authorities, or visitors who spot an outdated
            link, attribution error, or inaccuracy can contact{" "}
            <strong className="font-medium text-foreground">
              {siteConfig.operator.name}
            </strong>{" "}
            at{" "}
            <a
              href={`mailto:${siteConfig.operator.contactEmail}`}
              className="font-medium text-accent hover:underline"
            >
              {siteConfig.operator.contactEmail}
            </a>{" "}
            or follow the{" "}
            <Link
              href="/privacy#grievance"
              className="font-medium text-accent hover:underline"
            >
              Grievance Redressal process
            </Link>
            .
          </p>
        </section>
      </div>
    </article>
  );
}
