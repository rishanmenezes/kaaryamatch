"use client";

import * as React from "react";
import { Check, Copy, MessageCircle, Share2 } from "lucide-react";
import { buildOpportunitySharePayload } from "@/lib/share";
import { useToast } from "@/components/shared/toast-provider";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ShareOpportunityButtonProps {
  slug: string;
  title: string;
  companyName: string;
  summary?: string | null;
  locationText?: string | null;
  employmentTypeLabel?: string | null;
  disabled?: boolean;
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ShareOpportunityButton({
  slug,
  title,
  companyName,
  summary,
  locationText,
  employmentTypeLabel,
  disabled = false,
}: ShareOpportunityButtonProps) {
  const { notify } = useToast();
  const [open, setOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [copyError, setCopyError] = React.useState(false);

  const payload = React.useMemo(
    () =>
      buildOpportunitySharePayload({
        slug,
        title,
        companyName,
        summary,
        locationText,
        employmentTypeLabel,
      }),
    [slug, title, companyName, summary, locationText, employmentTypeLabel]
  );

  async function handleCopy() {
    setCopyError(false);
    const ok = await copyTextSafely(payload.url);
    if (ok) {
      setCopied(true);
      notify("Opportunity link copied", "accent");
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      setCopyError(true);
      notify("Could not copy link. Select the URL manually.", "default");
    }
  }

  async function handleTriggerClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      e.preventDefault();
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
        });
        return;
      } catch (err) {
        // User dismissed the native share sheet
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Unexpected failure — fall back to compact popover
        setOpen(true);
      }
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={handleTriggerClick}
          aria-label="Share opportunity"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Share</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="no-print w-80 space-y-3 p-3.5"
      >
        <div>
          <p className="text-xs font-semibold text-foreground">Share opportunity</p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-foreground-subtle" title={payload.url}>
            {payload.url.replace(/^https?:\/\//, "")}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="w-full justify-start"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? "Copied link" : "Copy link"}</span>
          </Button>

          <Button asChild variant="outline" size="sm" className="w-full justify-start">
            <a
              href={payload.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <MessageCircle className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Share on WhatsApp</span>
            </a>
          </Button>
        </div>

        {copyError ? (
          <p role="alert" className="text-[11px] text-danger">
            Clipboard access was blocked. Copy the URL shown above manually.
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
