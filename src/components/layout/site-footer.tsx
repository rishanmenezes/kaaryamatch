import Link from "next/link";
import { ArrowUp, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { BrandWordmark } from "@/components/layout/logo-mark";

export function SiteFooter() {
  const year = 2026;

  return (
    <footer className="border-t border-border bg-surface-muted/70">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Link
              href="/"
              aria-label={`${siteConfig.name} home`}
              className="inline-flex items-center transition-opacity hover:opacity-90"
            >
              <BrandWordmark markClassName="h-7 w-7" textClassName="text-[17px]" />
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-foreground-muted">
              {siteConfig.supportingMessage} Built for India — not a recruitment
              agency, never guarantees placements.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-foreground-muted">
              <ShieldCheck
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              <span>
                Open public browsing — no candidate registration required.
              </span>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Discover
            </h2>
            <ul className="mt-3 space-y-2.5">
              {siteConfig.footerDiscoveryLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-foreground-muted transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Tracks
            </h2>
            <ul className="mt-3 space-y-2.5">
              {siteConfig.secondaryQuickLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-foreground-muted transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Transparency & Policies
            </h2>
            <ul className="mt-3 space-y-2.5">
              {siteConfig.footerPolicyLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-foreground-muted transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-foreground-subtle">
              Source attribution and original application links remain separate.
              Grievance contact:{" "}
              <a
                href={`mailto:${siteConfig.operator.grievanceEmail}`}
                className="font-medium text-foreground-muted hover:text-accent hover:underline"
              >
                {siteConfig.operator.grievanceEmail}
              </a>{" "}
              ({siteConfig.operator.grievanceOfficerName}) &middot;{" "}
              <Link
                href="/privacy#grievance"
                className="font-medium text-accent hover:underline"
              >
                Grievance Redressal
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-xs text-foreground-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteConfig.name} &middot; Operated by{" "}
            {siteConfig.operator.name} (individual operator,{" "}
            {siteConfig.operator.country}).
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Verify eligibility, compensation, and dates on the original
              destination.
            </span>
            <a
              href="#main-content"
              className="inline-flex items-center gap-1 font-medium text-foreground-muted hover:text-foreground"
            >
              <span>Top</span>
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
