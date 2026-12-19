import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { BrandWordmark } from "@/components/layout/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { AdminSetPasswordForm } from "@/components/admin/set-password-form";

export const metadata: Metadata = {
  title: "Set Administrator Password",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

export default async function AdminSetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-surface-muted/50">
      <div
        className="hero-vignette pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div
        className="hero-grid-bg pointer-events-none absolute inset-0"
        aria-hidden="true"
      />

      <header className="relative flex h-14 items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to {siteConfig.name}</span>
        </Link>
        <ThemeToggle />
      </header>

      <div className="relative flex flex-1 items-center justify-center px-4 py-6">
        <div className="w-full max-w-md space-y-4">
          <div className="surface-shadow rounded-xl border border-border-strong bg-surface/95 p-6 backdrop-blur-sm sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <BrandWordmark markClassName="h-7 w-7" textClassName="text-base" />
              <Badge variant="outline" className="font-mono text-[10px] uppercase">
                Invite Setup
              </Badge>
            </div>

            <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-foreground">
              Set administrator password
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
              Complete your private administrator invitation. After saving your
              password, you will be redirected to enroll TOTP two-factor
              authentication before CMS access is unlocked.
            </p>

            <div className="mt-6">
              <AdminSetPasswordForm initialCode={params.code ?? ""} />
            </div>

            <div className="mt-6 flex items-start gap-2 border-t border-border pt-4 text-[11px] leading-relaxed text-foreground-subtle">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>
                Only pre-authorized accounts listed in{" "}
                <code className="font-mono">public.admin_accounts</code> and{" "}
                <code className="font-mono">ADMIN_EMAIL_ALLOWLIST</code> can
                complete setup.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
