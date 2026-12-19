import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Info, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { getSupabaseConfigStatus } from "@/lib/env";
import { getAdminSession } from "@/lib/admin-auth";
import { BrandWordmark } from "@/components/layout/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { AdminLoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = {
  title: "Administrator Sign In",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getAdminSession();
  if (session.authorized) {
    redirect("/admin");
  }
  if (session.reason === "mfa_required") {
    redirect("/admin/mfa");
  }

  const params = await searchParams;
  const config = getSupabaseConfigStatus();

  const initialError =
    params.error === "forbidden"
      ? "Your account is authenticated but not listed as an active administrator."
      : params.error === "inactive"
        ? "This administrator account has been deactivated."
        : params.error === "unconfigured"
          ? "Database authentication is not configured yet."
          : params.error === "mfa_required"
            ? "Multi-factor authentication verification is required before entering the CMS."
            : undefined;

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
                Private
              </Badge>
            </div>

            <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-foreground">
              Administrator sign in
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-foreground-muted">
              Authorized operators only. Public candidate registration is
              disabled—visitors browse all published opportunities without an
              account.
            </p>

            {!config.isAdminReady ? (
              <div
                role="status"
                className="mt-5 space-y-2 rounded-md border border-warning-border bg-warning-soft p-3.5 text-xs text-warning"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Supabase admin setup required</span>
                </p>
                <p className="leading-relaxed">
                  Private sign-in is safely disabled until your Supabase project
                  credentials are configured and administrator authentication is
                  enabled in your environment. See{" "}
                  <code className="font-mono">README.md</code> for required
                  environment variables.
                </p>
              </div>
            ) : null}

            <div className="mt-6">
              <AdminLoginForm
                disabled={!config.isAdminReady}
                initialError={initialError}
              />
            </div>

            <div className="mt-6 flex items-start gap-2 border-t border-border pt-4 text-[11px] leading-relaxed text-foreground-subtle">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>
                Sessions are verified server-side via Supabase Auth and enforced
                by PostgreSQL Row Level Security.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
