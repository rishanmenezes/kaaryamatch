"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Link2Off,
  Loader2,
  XCircle,
} from "lucide-react";
import {
  transitionOpportunityStatusAction,
  updateOpportunityVerificationAction,
} from "@/app/admin/actions";
import { VERIFICATION_INTERVAL_OPTIONS } from "@/lib/intelligence/verification";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/ui/select";

interface VerificationActionsProps {
  opportunityId: string;
  currentIntervalDays: number;
  requiresCorrection?: boolean;
  destinationInaccessible?: boolean;
}

export function VerificationActions({
  opportunityId,
  currentIntervalDays,
  requiresCorrection = false,
  destinationInaccessible = false,
}: VerificationActionsProps) {
  const router = useRouter();
  const [intervalDays, setIntervalDays] = React.useState(currentIntervalDays || 7);
  const [busy, setBusy] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const [closeReason, setCloseReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  async function markVerified() {
    setBusy(true);
    setError(null);
    const res = await updateOpportunityVerificationAction({
      opportunityId,
      needsReverification: false,
      requiresCorrection: false,
      destinationInaccessible: false,
      verificationIntervalDays: intervalDays,
      notes: `Confirmed active during verification review (next check in ${intervalDays} day(s)).`,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to mark verified.");
      return;
    }
    router.refresh();
  }

  async function toggleCorrection() {
    setBusy(true);
    setError(null);
    const next = !requiresCorrection;
    const res = await updateOpportunityVerificationAction({
      opportunityId,
      needsReverification: next,
      requiresCorrection: next,
      verificationIntervalDays: intervalDays,
      notes: next
        ? "Flagged as requiring data correction."
        : "Correction flag cleared.",
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to update correction flag.");
      return;
    }
    router.refresh();
  }

  async function toggleInaccessible() {
    setBusy(true);
    setError(null);
    const next = !destinationInaccessible;
    const res = await updateOpportunityVerificationAction({
      opportunityId,
      needsReverification: next,
      destinationInaccessible: next,
      verificationIntervalDays: intervalDays,
      notes: next
        ? "Application destination appeared inaccessible — flagged for re-verification (NOT auto-closed)."
        : "Application destination verified accessible.",
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to update link flag.");
      return;
    }
    router.refresh();
  }

  async function confirmClose() {
    if (!closeReason.trim()) {
      setError("Enter an explicit confirmation reason (e.g. confirmed closed on employer portal).");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await transitionOpportunityStatusAction(
      opportunityId,
      "closed",
      closeReason.trim()
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to close listing.");
      return;
    }
    setClosing(false);
    setCloseReason("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`interval-${opportunityId}`}>
          Verification interval
        </label>
        <div className="w-32">
          <AppSelect
            id={`interval-${opportunityId}`}
            value={String(intervalDays)}
            disabled={busy}
            onValueChange={(val) => setIntervalDays(Number(val))}
            options={VERIFICATION_INTERVAL_OPTIONS.map((opt) => ({
              value: String(opt.value),
              label: `${opt.value}d interval`,
            }))}
            className="h-8 text-xs"
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="accent"
          disabled={busy}
          onClick={markVerified}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Mark verified</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={toggleCorrection}
          title="Flag or clear data correction required"
        >
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{requiresCorrection ? "Clear fix" : "Needs fix"}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={toggleInaccessible}
          title="Flag or clear inaccessible application destination"
        >
          <Link2Off className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{destinationInaccessible ? "Link OK" : "Bad link"}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setClosing((prev) => !prev);
            setError(null);
          }}
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Close</span>
        </Button>
      </div>

      {closing ? (
        <div className="flex w-full max-w-md flex-col gap-2 rounded-md border border-border bg-surface-muted/60 p-2.5 sm:flex-row sm:items-center">
          <Input
            value={closeReason}
            onChange={(e) => setCloseReason(e.target.value)}
            placeholder="Reason confirming closure..."
            className="h-8 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-danger-border bg-danger-soft text-danger hover:bg-danger-soft/80"
            disabled={busy}
            onClick={confirmClose}
          >
            Confirm close
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-center gap-1 text-xs text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
