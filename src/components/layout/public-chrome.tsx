"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { DataModeBanner } from "@/components/layout/data-mode-banner";
import { ToastProvider } from "@/components/shared/toast-provider";
import { CandidateWorkspaceProvider } from "@/components/opportunities/candidate-workspace-provider";
import { CommandPalette } from "@/components/layout/command-palette";
import { SavedJobsDrawer } from "@/components/opportunities/saved-jobs-drawer";
import { CompareWorkspace } from "@/components/opportunities/compare-workspace";
import { PreferencesDrawer } from "@/components/candidate/preferences-drawer";

interface PublicChromeProps {
  isSampleMode: boolean;
  children: React.ReactNode;
}

/**
 * Wraps public routes with the navigation shell, Cmd+K quick launcher,
 * local saved-jobs shortlist drawer, and side-by-side comparison workspace.
 * Keeps /admin cleanly isolated inside its own private dashboard chrome.
 */
export function PublicChrome({ isSampleMode, children }: PublicChromeProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute) {
    return (
      <ToastProvider>
        <main id="main-content" className="min-h-screen">
          {children}
        </main>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <CandidateWorkspaceProvider>
        <div className="flex min-h-screen flex-col">
          <DataModeBanner isSampleMode={isSampleMode} />
          <SiteHeader />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </div>
        <CommandPalette />
        <SavedJobsDrawer />
        <CompareWorkspace />
        <PreferencesDrawer />
      </CandidateWorkspaceProvider>
    </ToastProvider>
  );
}
