"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AlertVerifyClient({ token }: { token: string }) {
  const [state, setState] = React.useState<"idle" | "verifying" | "verified" | "error">(
    token ? "idle" : "error"
  );
  const [message, setMessage] = React.useState(
    token
      ? "Click the button below to confirm your email job alert subscription."
      : "No verification token was provided in this link."
  );
  const [manageToken, setManageToken] = React.useState<string | null>(null);

  async function handleConfirm() {
    setState("verifying");
    try {
      const res = await fetch("/api/alerts/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = (await res.json()) as {
        message?: string;
        manageToken?: string;
        error?: string;
      };
      if (!res.ok) {
        setState("error");
        setMessage(json.error || "Unable to verify this link.");
        return;
      }
      setState("verified");
      setMessage(json.message || "Your email alerts are now active.");
      if (json.manageToken) setManageToken(json.manageToken);
    } catch {
      setState("error");
      setMessage("Network error while verifying your token.");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
      <div className="rounded-xl border border-border bg-surface p-7 text-center">
        {state === "verified" ? (
          <CheckCircle2 className="mx-auto h-9 w-9 text-accent" aria-hidden="true" />
        ) : state === "error" ? (
          <AlertTriangle className="mx-auto h-9 w-9 text-danger" aria-hidden="true" />
        ) : null}

        <h1 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-foreground">
          {state === "verified"
            ? "Alerts confirmed"
            : state === "error"
              ? "Verification failed"
              : "Confirm email alerts"}
        </h1>
        <p className="mt-2 text-sm text-foreground-muted">{message}</p>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {state === "idle" ? (
            <Button type="button" onClick={() => void handleConfirm()}>
              Confirm subscription
            </Button>
          ) : null}
          {state === "verifying" ? (
            <Button type="button" disabled>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Verifying…</span>
            </Button>
          ) : null}
          {state === "verified" && manageToken ? (
            <Button asChild variant="accent">
              <Link href={`/alerts/manage?token=${encodeURIComponent(manageToken)}`}>
                Manage preferences
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href="/jobs">Browse jobs</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
