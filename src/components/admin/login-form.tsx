"use client";

import * as React from "react";
import { AlertCircle, Loader2, Lock } from "lucide-react";
import { adminSignInAction, type ActionResult } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdminLoginFormProps {
  disabled: boolean;
  initialError?: string;
}

export function AdminLoginForm({
  disabled,
  initialError,
}: AdminLoginFormProps) {
  const [state, formAction, isPending] = React.useActionState<
    ActionResult | null,
    FormData
  >(adminSignInAction, null);

  const errorMessage = state?.error ?? initialError;

  return (
    <form action={formAction} className="space-y-4">
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="admin-email">Administrator email</Label>
        <Input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          disabled={disabled || isPending}
          placeholder="admin@yourdomain.in"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="admin-password">Password</Label>
        <Input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled || isPending}
          placeholder="Enter your password"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={disabled || isPending}
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Verifying credentials...</span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Sign in to Admin CMS</span>
          </>
        )}
      </Button>
    </form>
  );
}
