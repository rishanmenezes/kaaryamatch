"use client";

import * as React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("Global error boundary caught:", error.digest ?? error.message);
  }, [error]);

  return (
    <html lang="en-IN">
      <body className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center text-slate-900">
        <h1 className="text-xl font-semibold">Application error</h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">
          Something went wrong while loading the application.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Reload page
        </button>
      </body>
    </html>
  );
}
