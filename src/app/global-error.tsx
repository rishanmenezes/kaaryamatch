"use client";

import * as React from "react";
import "./globals.css";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("Global error boundary caught:", error.digest ?? "unknown");
  }, [error]);

  return (
    <html lang="en-IN">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
        <h1 className="text-xl font-semibold">Application error</h1>
        <p className="mt-2 max-w-md text-sm text-foreground-muted">
          Something went wrong while loading the application.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Reload page
        </button>
      </body>
    </html>
  );
}
