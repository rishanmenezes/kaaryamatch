export default function AdminLoading() {
  return (
    <div
      className="flex min-h-screen bg-surface-muted/45 text-foreground"
      role="status"
      aria-live="polite"
      aria-label="Loading admin view"
    >
      <div className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <div className="h-7 w-7 animate-pulse rounded-md bg-muted" />
          <div className="space-y-1.5">
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            <div className="h-2.5 w-20 animate-pulse rounded bg-muted" />
          </div>
        </div>
        <div className="space-y-2 p-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-9 animate-pulse rounded-md bg-muted/80"
            />
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-border bg-background/95 px-4 sm:px-6 lg:px-8">
          <div className="h-3.5 w-40 animate-pulse rounded bg-muted" />
          <div className="h-8 w-28 animate-pulse rounded-md bg-muted" />
        </div>

        <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="space-y-2">
              <div className="h-7 w-56 animate-pulse rounded-md bg-muted" />
              <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted/80" />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-lg border border-border bg-surface"
                />
              ))}
            </div>

            <div className="h-64 animate-pulse rounded-lg border border-border bg-surface" />
          </div>
        </div>
      </div>
    </div>
  );
}
