"use client";

import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Shield,
} from "lucide-react";
import type { AdminRole } from "@/types/domain";
import { cn } from "@/lib/utils";
import { adminSignOutAction } from "@/app/admin/actions";
import { BrandWordmark, LogoMark } from "@/components/layout/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const ADMIN_NAV = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Intake", href: "/admin/intake", icon: Inbox, exact: false },
  { label: "Imports", href: "/admin/imports", icon: FileSpreadsheet, exact: false },
  { label: "Jobs", href: "/admin/jobs", icon: Briefcase, exact: false },
  { label: "Companies", href: "/admin/companies", icon: Building2, exact: false },
  { label: "Sources", href: "/admin/sources", icon: Link2, exact: false },
  { label: "Verification", href: "/admin/verification", icon: CheckCircle2, exact: false },
  { label: "Notifications", href: "/admin/notifications", icon: Mail, exact: false },
] as const;

interface AdminShellProps {
  email: string;
  role: AdminRole;
  children: React.ReactNode;
}

function isNavActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function formatAdminRole(role: AdminRole): string {
  switch (role) {
    case "super_admin":
      return "Super admin";
    case "curator":
      return "Curator";
    case "reviewer":
      return "Reviewer";
  }
}

function AdminNavLinkContent({
  label,
  icon: Icon,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden={true} />
      ) : (
        <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
      )}
      <span className={pending ? "text-foreground" : undefined}>{label}</span>
    </>
  );
}

function SidebarNavLinks({
  pathname,
  asSheetClose,
}: {
  pathname: string;
  asSheetClose?: boolean;
}) {
  return (
    <nav aria-label="Admin navigation" className="space-y-1">
      {ADMIN_NAV.map((item) => {
        const active = isNavActive(pathname, item.href, item.exact);
        const linkEl = (
          <Link
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-accent-soft text-accent border border-accent-border"
                : "border border-transparent text-foreground-muted hover:bg-muted hover:text-foreground"
            )}
          >
            <AdminNavLinkContent label={item.label} icon={item.icon} />
          </Link>
        );

        return asSheetClose ? (
          <SheetClose asChild key={item.href}>
            {linkEl}
          </SheetClose>
        ) : (
          <React.Fragment key={item.href}>{linkEl}</React.Fragment>
        );
      })}
    </nav>
  );
}

export function AdminShell({ email, role, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen bg-surface-muted/45 text-foreground">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <LogoMark className="h-7 w-7" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-none tracking-[-0.03em]">
              Kaarya<span className="brand-gradient-text">Match</span>
            </p>
            <p className="mt-1 text-[11px] font-medium text-accent">
              Private Admin CMS
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <SidebarNavLinks pathname={pathname} />

          <div className="mt-6 border-t border-border pt-4">
            <Link
              href="/jobs"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-md border border-border bg-surface-muted/60 px-3 py-2 text-xs font-medium text-foreground-muted transition-colors hover:bg-muted hover:text-foreground"
            >
              <span>Open public site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="border-t border-border p-4">
          <div className="rounded-md border border-border bg-surface-muted/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground-subtle">
                <Shield className="h-3 w-3 text-accent" aria-hidden="true" />
                Signed in
              </span>
              <Badge variant="outline" className="text-[10px]">
                {formatAdminRole(role)}
              </Badge>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-foreground">
              {email}
            </p>
            <form action={adminSignOutAction} className="mt-3">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="w-full justify-center"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Open admin menu"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="max-w-xs">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <BrandWordmark markClassName="h-6 w-6" textClassName="text-base" />
                  </SheetTitle>
                  <SheetDescription className="truncate font-mono text-[11px]">
                    {email} · {formatAdminRole(role)}
                  </SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-4">
                  <SidebarNavLinks pathname={pathname} asSheetClose />
                </div>
                <div className="border-t border-border p-4">
                  <form action={adminSignOutAction}>
                    <Button type="submit" variant="outline" size="sm" className="w-full">
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign out</span>
                    </Button>
                  </form>
                </div>
              </SheetContent>
            </Sheet>

            <span className="text-xs font-medium uppercase tracking-wider text-foreground-subtle">
              Internal Curation & Verification
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/jobs/new"
              className="hidden rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover sm:inline-flex"
            >
              + New opportunity
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </div>
      </div>
    </div>
  );
}
