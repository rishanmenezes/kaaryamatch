"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AlertUnsubscribeClient({ token }: { token: string }) {
  const [state, setState] = React.useState<"idle" | "working" | "done" | "error">(
    token ? "idle" : "error"
  );
  const [message, setMessage] = React.useState(
    token
      ? "Click below to unsubscribe immediately. No login is required."
      : "No unsubscribe token was provided in this link."
  );

  async function handleUnsubscribe() {
    setState("working");
    try {
      const res = await fetch("/api/alerts/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setState("error");
        setMessage(json.error || "Unable to unsubscribe with this link.");
        return;
      }
      setState("done");
      setMessage(
        json.message || "You have been unsubscribed immediately from all email alerts."
      );
    } catch {
      setState("error");
      setMessage("Network error while processing unsubscribe request.");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-xl border border-border bg-surface p-7 text-center">
        {state === "done" ? (
          <CheckCircle2 className="mx-auto h-9 w-9 text-accent" aria-hidden="true" />
        ) : state === "error" ? (
          <AlertTriangle className="mx-auto h-9 w-9 text-danger" aria-hidden="true" />
        ) : null}

        <h1 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-foreground">
          {state === "done"
            ? "Unsubscribed"
            : state === "error"
              ? "Unsubscribe unavailable"
              : "Unsubscribe from email alerts"}
        </h1>
        <p className="mt-2 text-sm text-foreground-muted">{message}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {state === "idle" || state === "working" ? (
            <Button
              type="button"
              disabled={state === "working"}
              onClick={() => void handleUnsubscribe()}
            >
              {state === "working" ? "Unsubscribing…" : "Unsubscribe now"}
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href="/jobs">Back to jobs</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
