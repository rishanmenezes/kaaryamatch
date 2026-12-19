"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  adminSignOutAction,
  resetUnverifiedTotpFactorsAction,
  startAdminTotpEnrollmentAction,
  verifyAdminTotpAction,
  type ActionResult,
  type EnrolledTotpPayload,
} from "@/app/admin/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface VerifiedTotpFactorSummary {
  id: string;
  friendlyName: string;
  createdAt: string;
}

interface AdminMfaPanelProps {
  email: string;
  verifiedFactors: VerifiedTotpFactorSummary[];
  unverifiedFactorCount: number;
}

export function AdminMfaPanel({
  email,
  verifiedFactors,
  unverifiedFactorCount,
}: AdminMfaPanelProps) {
  const hasVerifiedFactor = verifiedFactors.length > 0;
  const [selectedFactorId, setSelectedFactorId] = React.useState(
    verifiedFactors[0]?.id ?? ""
  );
  const [enrollment, setEnrollment] =
    React.useState<EnrolledTotpPayload | null>(null);
  const [enrollBusy, setEnrollBusy] = React.useState(false);
  const [resetBusy, setResetBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [staleCount, setStaleCount] = React.useState(unverifiedFactorCount);
  const [copiedSecret, setCopiedSecret] = React.useState(false);

  const [verifyState, verifyAction, isVerifying] = React.useActionState<
    ActionResult | null,
    FormData
  >(verifyAdminTotpAction, null);

  const displayError = actionError ?? verifyState?.error ?? null;

  async function handleStartEnrollment() {
    setActionError(null);
    setEnrollBusy(true);
    try {
      const result = await startAdminTotpEnrollmentAction();
      if (!result.ok || !result.data) {
        setActionError(result.error ?? "Could not start MFA setup.");
        return;
      }
      setEnrollment(result.data);
      setStaleCount(0);
    } catch {
      setActionError("Unexpected error while starting MFA setup.");
    } finally {
      setEnrollBusy(false);
    }
  }

  async function handleResetUnverified() {
    setActionError(null);
    setResetBusy(true);
    try {
      const result = await resetUnverifiedTotpFactorsAction();
      if (!result.ok) {
        setActionError(result.error ?? "Could not clear incomplete setup.");
        return;
      }
      setEnrollment(null);
      setStaleCount(0);
    } catch {
      setActionError("Unexpected error while clearing incomplete setup.");
    } finally {
      setResetBusy(false);
    }
  }

  async function handleCopySecret() {
    if (!enrollment?.secret) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      setActionError("Clipboard copy unavailable — select and copy the key manually.");
    }
  }

  const activeFactorId = hasVerifiedFactor
    ? selectedFactorId
    : (enrollment?.factorId ?? "");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-muted/60 px-3 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-foreground-subtle">
            Signed-in administrator
          </p>
          <p className="truncate font-mono text-xs text-foreground">{email}</p>
        </div>
        <Badge variant="warning" className="shrink-0 font-mono text-[10px] uppercase">
          AAL1 → AAL2
        </Badge>
      </div>

      {displayError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{displayError}</span>
        </div>
      ) : null}

      {hasVerifiedFactor ? (
        <form action={verifyAction} className="space-y-4">
          {verifiedFactors.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor="mfa-factor-select">Authenticator device</Label>
              <select
                id="mfa-factor-select"
                name="factorId"
                value={selectedFactorId}
                onChange={(e) => setSelectedFactorId(e.target.value)}
                className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {verifiedFactors.map((factor) => (
                  <option key={factor.id} value={factor.id}>
                    {factor.friendlyName}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <input type="hidden" name="factorId" value={activeFactorId} />
          )}

          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">6-digit authenticator code</Label>
            <Input
              id="mfa-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9\s]{6,8}"
              maxLength={8}
              required
              autoFocus
              disabled={isVerifying}
              placeholder="000000"
              className="text-center font-mono text-lg tracking-[0.35em]"
            />
            <p className="text-[11px] text-foreground-subtle">
              Open your TOTP authenticator app (Google Authenticator, 1Password,
              Bitwarden, or Authy) and enter the current code.
            </p>
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isVerifying || !activeFactorId}
          >
            {isVerifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Verifying code...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Verify &amp; open Admin CMS</span>
              </>
            )}
          </Button>
        </form>
      ) : !enrollment ? (
        <div className="space-y-4">
          <div className="rounded-md border border-border bg-surface-muted/40 p-4 text-xs leading-relaxed text-foreground-muted">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <Smartphone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Authenticator enrollment required</span>
            </p>
            <p className="mt-1.5">
              Your administrator account requires multi-factor authentication
              (AAL2). Until a TOTP authenticator is verified, CMS pages, Server
              Actions, and PostgreSQL RLS policies block all administrative
              operations.
            </p>
          </div>

          {staleCount > 0 ? (
            <div className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-soft p-3 text-xs text-warning">
              <p>
                {staleCount} incomplete authenticator setup
                {staleCount === 1 ? " was" : "s were"} detected. Unverified
                factors cannot satisfy MFA—reset or start a fresh setup below.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                onClick={handleResetUnverified}
                disabled={resetBusy || enrollBusy}
              >
                {resetBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Clear incomplete setup</span>
              </Button>
            </div>
          ) : null}

          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={handleStartEnrollment}
            disabled={enrollBusy || resetBusy}
          >
            {enrollBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating setup key...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Set up authenticator app</span>
              </>
            )}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrollment.qrCodeDataUrl}
              alt="Scan this QR code with your TOTP authenticator app"
              width={184}
              height={184}
              className="h-44 w-44"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="totp-manual-secret">
              Manual setup key (if you cannot scan the QR code)
            </Label>
            <div className="flex items-center gap-2">
              <code
                id="totp-manual-secret"
                className="flex-1 overflow-x-auto rounded-md border border-border bg-surface-muted px-3 py-2 font-mono text-xs text-foreground"
              >
                {enrollment.secret}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopySecret}
                aria-label="Copy manual setup key"
              >
                {copiedSecret ? (
                  <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          <form action={verifyAction} className="space-y-4 pt-1">
            <input type="hidden" name="factorId" value={enrollment.factorId} />

            <div className="space-y-1.5">
              <Label htmlFor="mfa-enroll-code">
                Confirm with 6-digit code from your app
              </Label>
              <Input
                id="mfa-enroll-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9\s]{6,8}"
                maxLength={8}
                required
                autoFocus
                disabled={isVerifying}
                placeholder="000000"
                className="text-center font-mono text-lg tracking-[0.35em]"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Button type="submit" size="lg" className="w-full" disabled={isVerifying}>
                {isVerifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying authenticator...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Verify &amp; enable MFA</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetUnverified}
                disabled={resetBusy || isVerifying}
              >
                {resetBusy ? "Resetting..." : "Cancel & restart setup"}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="border-t border-border pt-4">
        <form action={adminSignOutAction}>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="w-full justify-center"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
