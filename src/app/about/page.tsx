import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { BrandWordmark } from "@/components/layout/logo-mark";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About",
  description: `About ${siteConfig.name} — ${siteConfig.tagline} Discover government and private jobs, internships, apprenticeships and more across India.`,
  alternates: { canonical: "/about" },
  openGraph: {
    url: "/about",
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

export default function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <BrandWordmark markClassName="h-8 w-8" textClassName="text-xl" />
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.025em] text-foreground">
        {siteConfig.tagline}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
        {siteConfig.supportingMessage}
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-foreground-muted">
        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Built exclusively for India
          </h2>
          <p className="mt-2">
            Indian job seekers routinely search across dozens of separate career
            portals, recruitment notices, and campus announcements just to
            compare eligibility, deadlines, and compensation. {siteConfig.name}{" "}
            brings together government and PSU recruitment, private-sector jobs,
            fresher and entry-level roles, experienced hiring, internships,
            apprenticeships, graduate programmes, off-campus drives, and walk-in
            interviews across industries in one organized place.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Not a recruitment agency
          </h2>
          <p className="mt-2">
            {siteConfig.name} is an informational discovery index. We do not
            employ candidates, act as a placement agency, charge candidates to
            view listings, or guarantee shortlisting or job offers. Every listing
            attributes its source and links separately to the official
            application destination.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Privacy &amp; access
          </h2>
          <p className="mt-2">
            Search, eligibility checks, saved jobs, comparison, and followed
            companies work directly in the browser without creating a candidate
            account. Optional email job alerts are currently disabled.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-foreground">
            Operator &amp; contact
          </h2>
          <p className="mt-2">
            {siteConfig.name} is operated by{" "}
            <strong className="font-medium text-foreground">
              {siteConfig.operator.name}
            </strong>
            , {siteConfig.operator.status.toLowerCase()}, based in{" "}
            {siteConfig.operator.country}. For enquiries, listing corrections, or
            complaints, write to{" "}
            <a
              href={`mailto:${siteConfig.operator.contactEmail}`}
              className="font-medium text-accent hover:underline"
            >
              {siteConfig.operator.contactEmail}
            </a>{" "}
            or see{" "}
            <Link
              href="/privacy#grievance"
              className="font-medium text-accent hover:underline"
            >
              Grievance Redressal
            </Link>
            .
          </p>
        </section>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 border-t border-border pt-6">
        <Button asChild>
          <Link href="/jobs">Explore opportunities</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/sources-and-methodology">Sources &amp; methodology</Link>
        </Button>
      </div>
    </article>
  );
}
