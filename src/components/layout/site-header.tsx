"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Bookmark,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { BrandWordmark } from "@/components/layout/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { useCandidateWorkspace } from "@/components/opportunities/candidate-workspace-provider";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const emptySubscribe = () => () => {};

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDark = mounted && resolvedTheme === "dark";

  const {
    savedItems,
    setSavedDrawerOpen,
    setCommandOpen,
    hasPreferences,
    setPreferencesOpen,
  } = useCandidateWorkspace();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-3 sm:h-16 sm:px-6 lg:px-8">
        {/* Left: Brand + Desktop Navigation */}
        <div className="flex min-w-0 flex-1 items-center gap-5 xl:gap-7">
          <Link
            href="/"
            aria-label={`${siteConfig.name} home`}
            className="flex min-w-0 max-w-full shrink items-center rounded-md py-1 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandWordmark
              markClassName="h-7 w-7"
              textClassName="text-[16px] sm:text-[16.5px]"
            />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-0.5 lg:flex"
          >
            {siteConfig.primaryNav.map((item) => {
              const active = isActiveRoute(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative rounded-lg px-3 py-1.5 text-[13.5px] font-medium whitespace-nowrap transition-colors",
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Controls (strictly kept minimal on narrow phones to prevent any overlap) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Desktop & Tablet quick search pill */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Search jobs and pages (Ctrl+K)"
            className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs whitespace-nowrap text-foreground-subtle transition-colors hover:border-border-strong hover:text-foreground sm:inline-flex cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Search</span>
            <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground-subtle">
              ⌘K
            </kbd>
          </button>

          {/* Mobile search button — large 40px tap target, plenty of room next to wordmark */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCommandOpen(true)}
            aria-label="Search jobs and pages"
            className="h-10 w-10 rounded-lg sm:hidden"
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </Button>

          {/* My Fit preferences (tablet+ in bar; mobile inside menu drawer) */}
          <button
            type="button"
            onClick={() => setPreferencesOpen(true)}
            aria-label="My Fit preferences"
            title="My Fit preferences"
            className="relative hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium whitespace-nowrap text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground sm:inline-flex cursor-pointer"
          >
            <SlidersHorizontal
              className={cn("h-3.5 w-3.5 shrink-0", hasPreferences && "text-accent")}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">My Fit</span>
            {hasPreferences ? (
              <span
                className="h-1.5 w-1.5 rounded-full bg-accent"
                aria-hidden="true"
              />
            ) : null}
          </button>

          {/* Saved shortlist (tablet+ in bar; mobile inside menu drawer) */}
          <button
            type="button"
            onClick={() => setSavedDrawerOpen(true)}
            aria-label={`Saved jobs (${savedItems.length})`}
            title="Saved jobs"
            className="relative hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium whitespace-nowrap text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground sm:inline-flex cursor-pointer"
          >
            <Bookmark
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                savedItems.length > 0 && "fill-accent text-accent"
              )}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">Saved</span>
            {savedItems.length > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold tabular-nums text-accent-foreground">
                {savedItems.length}
              </span>
            ) : null}
          </button>

          {/* Theme toggle (tablet+ in bar; mobile inside menu drawer) */}
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>

          {/* Mobile / Tablet menu drawer */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="relative h-10 w-10 rounded-lg sm:h-9 sm:w-9 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-[18px] w-[18px] sm:h-4 sm:w-4" aria-hidden="true" />
                {savedItems.length > 0 || hasPreferences ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent sm:hidden"
                  />
                ) : null}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="max-w-xs">
              <SheetHeader>
                <SheetTitle className="flex items-center">
                  <BrandWordmark markClassName="h-6 w-6" textClassName="text-base" />
                </SheetTitle>
              </SheetHeader>

              <nav
                aria-label="Mobile navigation"
                className="flex flex-1 flex-col gap-1 overflow-y-auto p-4"
              >
                {siteConfig.primaryNav.map((item) => {
                  const active = isActiveRoute(pathname, item.href);
                  return (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-accent-soft text-accent"
                            : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                        )}
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  );
                })}

                {/* Mobile-only quick access to My Fit, Saved, and Theme */}
                <div className="my-3 h-px bg-border sm:hidden" />
                <div className="space-y-1 sm:hidden">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
                    Workspace
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setPreferencesOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <SlidersHorizontal className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
                      <span>My Fit preferences</span>
                    </span>
                    {hasPreferences ? (
                      <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setSavedDrawerOpen(true);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Bookmark className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
                      <span>Saved jobs</span>
                    </span>
                    {savedItems.length > 0 ? (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-accent-foreground">
                        {savedItems.length}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme(isDark ? "light" : "dark")}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground cursor-pointer"
                  >
                    {mounted && isDark ? (
                      <Sun className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
                    ) : (
                      <Moon className="h-4 w-4 text-foreground-subtle" aria-hidden="true" />
                    )}
                    <span>{mounted && isDark ? "Light theme" : "Dark theme"}</span>
                  </button>
                </div>

                <div className="my-3 h-px bg-border" />

                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
                  Information
                </p>
                {siteConfig.footerPolicyLinks.map((item) => (
                  <SheetClose asChild key={item.href}>
                    <Link
                      href={item.href}
                      className="rounded-lg px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                    >
                      {item.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
