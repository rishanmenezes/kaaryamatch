"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Flag, Loader2, Pencil } from "lucide-react";
import type { OpportunityStatus } from "@/types/domain";
import {
  setOpportunityReverificationAction,
  transitionOpportunityStatusAction,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

interface JobRowActionsProps {
  id: string;
  slug: string;
  status: OpportunityStatus;
  needsReverification: boolean;
}

export function JobRowActions({
  id,
  slug,
  status,
  needsReverification,
}: JobRowActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  const isPublic =
    status === "published" || status === "closing_soon" || status === "closed";

  async function transition(target: OpportunityStatus) {
    setBusy(true);
    await transitionOpportunityStatusAction(id, target);
    setBusy(false);
    router.refresh();
  }

  async function toggleVerify() {
    setBusy(true);
    await setOpportunityReverificationAction(id, !needsReverification);
    setBusy(false);
    router.refresh();
  }

  return (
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

      {status === "draft" ? (
        <Button
          type="button"
          size="sm"
          variant="accent"
          disabled={busy}
          onClick={() => transition("published")}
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
          onClick={() => transition("closed")}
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
          onClick={() => transition("draft")}
          className="h-7 px-2.5 text-xs"
        >
          To draft
        </Button>
      )}
    </div>
  );
}
