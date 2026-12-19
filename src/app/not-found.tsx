import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-surface-muted text-foreground-subtle">
        <SearchX className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="font-mono text-xs uppercase tracking-wider text-foreground-subtle">
        404 · Not Found
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-foreground">
        This page could not be found
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
        The requested opportunity, company profile, or page may have moved or
        is not available in the current data source.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button asChild>
          <Link href="/jobs">Browse opportunities</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Homepage</Link>
        </Button>
      </div>
    </div>
  );
}
