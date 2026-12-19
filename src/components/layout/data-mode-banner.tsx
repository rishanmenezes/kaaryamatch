import Link from "next/link";
import { Info } from "lucide-react";

interface DataModeBannerProps {
  isSampleMode: boolean;
}

export function DataModeBanner({ isSampleMode }: DataModeBannerProps) {
  if (!isSampleMode) return null;

  return (
    <div
      role="status"
      className="border-b border-warning-border bg-warning-soft text-warning"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-xs sm:px-6 lg:px-8">
        <p className="flex items-center gap-2 font-medium">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Development preview: displaying visibly labelled fictional sample
            fixtures (<span className="font-mono">.example</span> URLs). No live
            job feeds are connected yet.
          </span>
        </p>
        <Link
          href="/sources-and-methodology"
          className="underline underline-offset-2 hover:opacity-80"
        >
          Data methodology
        </Link>
      </div>
    </div>
  );
}
