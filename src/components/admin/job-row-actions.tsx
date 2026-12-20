"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Eye, Flag, Loader2, Pencil, Trash2 } from "lucide-react";
import type { OpportunityStatus } from "@/types/domain";
import {
  deleteOpportunityAction,
  setOpportunityReverificationAction,
  transitionOpportunityStatusAction,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface JobRowActionsProps {
  id: string;
  slug: string;
  status: OpportunityStatus;
  needsReverification: boolean;
  canDelete?: boolean;
}

export function JobRowActions({
  id,
  slug,
  status,
  needsReverification,
  canDelete = false,
}: JobRowActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [closeDialogOpen, setCloseDialogOpen] = React.useState(false);
  const [closeReason, setCloseReason] = React.useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deleteReason, setDeleteReason] = React.useState("");

  const isPublic =
    status === "published" || status === "closing_soon" || status === "closed";

  async function transition(target: OpportunityStatus, reason?: string) {
    setBusy(true);
    setActionError(null);
    const res = await transitionOpportunityStatusAction(id, target, reason);
    setBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? "Could not update listing status.");
      return false;
    }
    router.refresh();
    return true;
  }

  async function handleConfirmClose(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = closeReason.trim();
    if (!trimmed) {
      setActionError("Enter a confirmation reason before closing this listing.");
      return;
    }
    const ok = await transition("closed", trimmed);
    if (ok) {
      setCloseDialogOpen(false);
      setCloseReason("");
    }
  }

  async function toggleVerify() {
    setBusy(true);
    setActionError(null);
    const res = await setOpportunityReverificationAction(id, !needsReverification);
    setBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? "Could not update verification status.");
      return;
    }
    router.refresh();
  }

  async function handleConfirmDelete() {
    setBusy(true);
    setActionError(null);
    const res = await deleteOpportunityAction(id, deleteReason);
    setBusy(false);
    if (!res.ok) {
      setActionError(res.error ?? "Could not delete listing.");
      return;
    }
    setDeleteDialogOpen(false);
    setDeleteReason("");
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Button asChild variant="ghost" size="icon" title="Edit listing">
          <Link href={`/admin/jobs/${id}/edit`} aria-label="Edit listing">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>

        <Button
          asChild
          variant="ghost"
          size="icon"
          title={isPublic ? "View live listing" : "Preview draft"}
        >
          <Link
            href={isPublic ? `/opportunities/${slug}` : `/admin/jobs/${id}/preview`}
            aria-label={isPublic ? "View live listing" : "Preview draft"}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={busy}
          onClick={toggleVerify}
          title={
            needsReverification
              ? "Mark verified now"
              : "Flag for re-verification"
          }
          aria-label={
            needsReverification
              ? "Mark verified now"
              : "Flag for re-verification"
          }
          className={needsReverification ? "text-warning" : undefined}
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : needsReverification ? (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </Button>

        {canDelete && status === "draft" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy}
            onClick={() => {
              setActionError(null);
              setDeleteReason("");
              setDeleteDialogOpen(true);
            }}
            title="Delete draft permanently"
            aria-label="Delete draft permanently"
            className="text-foreground-subtle hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        ) : null}

        {status === "draft" ? (
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={busy}
            onClick={() => void transition("published")}
            className="h-7 px-2.5 text-xs"
          >
            Publish
          </Button>
        ) : status === "published" || status === "closing_soon" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setActionError(null);
              setCloseDialogOpen(true);
            }}
            className="h-7 px-2.5 text-xs"
          >
            Close
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void transition("draft")}
            className="h-7 px-2.5 text-xs"
          >
            To draft
          </Button>
        )}
      </div>

      {actionError && !closeDialogOpen && !deleteDialogOpen ? (
        <p
          role="alert"
          className="inline-flex max-w-[260px] items-center gap-1 text-right text-[11px] text-danger"
        >
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </p>
      ) : null}

      <Dialog open={closeDialogOpen} onOpenChange={setCloseDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Close opportunity</DialogTitle>
            <DialogDescription>
              Record why this opportunity is being marked closed. Listings are
              never closed automatically without confirmation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmClose} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={`close-reason-${id}`}>Confirmation reason</Label>
              <Input
                id={`close-reason-${id}`}
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                placeholder="e.g. Confirmed closed on official employer portal"
                required
                autoFocus
                maxLength={300}
              />
            </div>
            {actionError ? (
              <p role="alert" className="text-xs text-danger">
                {actionError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseDialogOpen(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Closing…" : "Confirm close"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete draft permanently?</DialogTitle>
            <DialogDescription>
              Only draft opportunities can be permanently deleted. An audit
              record of the title, company, reference IDs, actor, and timestamp
              will be preserved. Linked intake records remain intact.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`delete-reason-${id}`}>Reason (optional)</Label>
            <Input
              id={`delete-reason-${id}`}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g. Duplicate draft created by mistake"
              maxLength={300}
            />
          </div>
          {actionError ? (
            <p role="alert" className="text-xs text-danger">
              {actionError}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmDelete()}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {busy ? "Deleting…" : "Delete draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
