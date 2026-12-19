"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import {
  acceptAdminInviteAndSetPasswordAction,
  type ActionResult,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdminSetPasswordFormProps {
  initialCode?: string;
}

export function AdminSetPasswordForm({
  initialCode = "",
}: AdminSetPasswordFormProps) {
  const accessTokenRef = React.useRef<HTMLInputElement>(null);
  const refreshTokenRef = React.useRef<HTMLInputElement>(null);
  const tokenBannerRef = React.useRef<HTMLDivElement>(null);

  const [state, formAction, isPending] = React.useActionState<
    ActionResult | null,
    FormData
  >(acceptAdminInviteAndSetPasswordAction, null);

  React.useEffect(() => {
    if (typeof window === "undefined" || !window.location.hash) return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token") ?? "";
    const refreshToken = hash.get("refresh_token") ?? "";

    if (accessToken && refreshToken) {
      if (accessTokenRef.current) accessTokenRef.current.value = accessToken;
      if (refreshTokenRef.current) refreshTokenRef.current.value = refreshToken;
      if (tokenBannerRef.current) tokenBannerRef.current.hidden = false;

      // Remove invite bearer tokens from URL bar & browser history immediately.
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }
  }, []);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="code" defaultValue={initialCode} />
      <input
        ref={accessTokenRef}
        type="hidden"
        name="accessToken"
        defaultValue=""
      />
      <input
        ref={refreshTokenRef}
        type="hidden"
        name="refreshToken"
        defaultValue=""
      />

      {state?.error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.error}</span>
        </div>
      ) : null}

      <div
        ref={tokenBannerRef}
        hidden={!initialCode}
        role="status"
        className="flex items-start gap-2 rounded-md border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs leading-relaxed text-accent"
      >
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Invitation link ready. Choose a strong password (12+ characters) to
          activate your account and proceed to authenticator MFA setup.
        </span>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="new-admin-password">New password</Label>
        <Input
          id="new-admin-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          disabled={isPending}
          placeholder="Minimum 12 characters"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="confirm-admin-password">Confirm password</Label>
        <Input
          id="confirm-admin-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          disabled={isPending}
          placeholder="Re-enter your password"
        />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Activating account...</span>
          </>
        ) : (
          <>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Save password &amp; continue to MFA</span>
          </>
        )}
      </Button>
    </form>
  );
}
