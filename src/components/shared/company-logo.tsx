"use client";

import * as React from "react";
import { cn, isSafeExternalUrl } from "@/lib/utils";

interface CompanyLogoProps {
  name: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses = {
  sm: "h-7 w-7 rounded-sm text-[11px]",
  md: "h-10 w-10 rounded-md text-xs",
  lg: "h-14 w-14 rounded-lg text-base",
} as const;

const AVATAR_TONES = [
  "bg-accent-soft text-accent border-accent-border",
  "bg-surface-muted text-foreground border-border-strong",
] as const;

function getCompanyMonogram(name: string): string {
  const cleaned = name.replace(/\(.*?\)/g, "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 1).toUpperCase();
  if (words.length >= 3 && /\bweb services\b/i.test(cleaned)) return "AW";
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

function getToneClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

const LOCAL_LOGO_RE = /^\/company-logos\/[a-z0-9-]+\.(?:png|svg|webp|jpe?g)$/i;

function resolveLogoUrl(url: string | null | undefined): {
  src: string | null;
  isLocalAsset: boolean;
} {
  if (!url) return { src: null, isLocalAsset: false };
  const trimmed = url.trim();
  if (LOCAL_LOGO_RE.test(trimmed)) {
    return { src: trimmed, isLocalAsset: true };
  }
  if (isSafeExternalUrl(trimmed)) {
    return { src: trimmed, isLocalAsset: false };
  }
  return { src: null, isLocalAsset: false };
}

export function CompanyLogo({
  name,
  logoUrl,
  size = "md",
  className,
}: CompanyLogoProps) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const { src: validUrl, isLocalAsset } = resolveLogoUrl(logoUrl);
  const showImage = Boolean(validUrl && failedUrl !== validUrl);
  const monogram = getCompanyMonogram(name);
  const toneClass = getToneClass(name);

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden border font-semibold tracking-tight select-none",
        showImage ? "border-border bg-white" : toneClass,
        sizeClasses[size],
        className
      )}
      role={showImage ? undefined : "img"}
      aria-label={showImage ? undefined : `${name} monogram`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={validUrl!}
          alt={`${name} logo`}
          className={cn(
            "h-full w-full object-contain bg-white",
            !isLocalAsset && "p-1"
          )}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(validUrl)}
        />
      ) : (
        <span aria-hidden="true">{monogram}</span>
      )}
    </div>
  );
}
