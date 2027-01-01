import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { siteConfig } from "@/config/site";
import { BrandWordmark } from "@/components/layout/logo-mark";

export function SiteFooter() {
  const year = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  return (
    <footer className="no-print relative border-t border-border bg-surface-muted/75">
      {/* Subtle brand-aligned hairline accent across top border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/45 to-transparent"
      />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand column */}
          <div className="flex flex-col items-start lg:col-span-4">
            <Link
              href="/"
              aria-label={`${siteConfig.name} home`}
              className="inline-flex items-center transition-opacity hover:opacity-90"
            >
              <BrandWordmark markClassName="h-8 w-8" textClassName="text-[18px]" />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-foreground-muted">
              {siteConfig.tagline}
            </p>
            <Link
              href="/jobs"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-border-strong/80 bg-surface px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent-border hover:bg-accent-soft/60 hover:text-accent"
            >
              <span>Explore opportunities</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Discover column */}
          <div className="lg:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
              Discover
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {siteConfig.footerDiscoveryLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-block text-sm text-foreground-muted transition-all hover:translate-x-0.5 hover:text-accent"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Tracks column */}
          <div className="lg:col-span-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
              Tracks
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {siteConfig.secondaryQuickLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-block text-sm text-foreground-muted transition-all hover:translate-x-0.5 hover:text-accent"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Transparency & Policies column */}
          <div className="lg:col-span-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
              Transparency &amp; Policies
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {siteConfig.footerPolicyLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-block text-sm text-foreground-muted transition-all hover:translate-x-0.5 hover:text-accent"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom legal & utility bar */}
        <div className="mt-10 flex flex-col gap-4 border-t border-border/80 pt-6 text-xs text-foreground-subtle sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium text-foreground-muted">
            © {year} {siteConfig.name}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span>
              Verify eligibility, compensation, and dates on the original
              destination.
            </span>
            <a
              href="#main-content"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-medium text-foreground-muted transition-colors hover:border-accent-border hover:bg-accent-soft/60 hover:text-accent"
            >
              <span>Back to top</span>
              <ArrowUp className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
