"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Menu, Search, SlidersHorizontal } from "lucide-react";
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
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const {
    savedItems,
    setSavedDrawerOpen,
    setCommandOpen,
    hasPreferences,
    setPreferencesOpen,
  } = useCandidateWorkspace();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-4 xl:gap-6">
          <Link
            href="/"
            aria-label={`${siteConfig.name} home`}
            className="flex shrink-0 items-center transition-opacity hover:opacity-90"
          >
            <BrandWordmark markClassName="h-7 w-7" textClassName="text-[16.5px]" />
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
                    "relative rounded-md px-2.5 py-1.5 text-[13.5px] font-medium whitespace-nowrap transition-colors xl:px-3",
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

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Quick Command Search (Cmd+K / Ctrl+K) */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Open quick search (Ctrl+K)"
            className="hidden h-9 shrink-0 items-center gap-2 rounded-md border border-border bg-surface px-3 text-xs whitespace-nowrap text-foreground-subtle transition-colors hover:border-border-strong hover:text-foreground sm:inline-flex cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Quick search</span>
            <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground-subtle">
              ⌘K
            </kbd>
          </button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCommandOpen(true)}
            aria-label="Open quick search"
            className="h-9 w-9 sm:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Button>

          {/* Account-free Candidate Fit Preferences Trigger */}
          <button
            type="button"
            onClick={() => setPreferencesOpen(true)}
            aria-label="Open My Fit preferences (stored locally)"
            title="Set your degree, batch, skills & job preferences locally (no login)"
            className="relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium whitespace-nowrap text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground cursor-pointer"
          >
            <SlidersHorizontal
              className={cn("h-3.5 w-3.5 shrink-0", hasPreferences && "text-accent")}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">My Fit</span>
            {hasPreferences ? (
              <span
                className="h-2 w-2 rounded-full bg-accent"
                aria-hidden="true"
              />
            ) : null}
          </button>

          {/* Local Saved Shortlist Drawer Trigger */}
          <button
            type="button"
            onClick={() => setSavedDrawerOpen(true)}
            aria-label={`Open saved jobs (${savedItems.length})`}
            title="Saved shortlist (stored locally on this device)"
            className="relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium whitespace-nowrap text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground cursor-pointer"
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

          <ThemeToggle />

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="max-w-xs">
              <SheetHeader>
                <SheetTitle className="flex items-center">
                  <BrandWordmark markClassName="h-6 w-6" textClassName="text-base" />
                </SheetTitle>
                <SheetDescription>
                  Open access — no account needed to browse or save roles.
                </SheetDescription>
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
                          "rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-muted text-foreground"
                            : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                        )}
                      >
                        {item.label}
                      </Link>
                    </SheetClose>
                  );
                })}

                <div className="my-3 h-px bg-border" />

                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
                  Platform & Policies
                </p>
                {siteConfig.footerPolicyLinks.map((item) => (
                  <SheetClose asChild key={item.href}>
                    <Link
                      href={item.href}
                      className="rounded-md px-3 py-2 text-sm text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground"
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
