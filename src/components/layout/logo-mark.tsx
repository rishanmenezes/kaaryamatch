import * as React from "react";
import { cn } from "@/lib/utils";

interface LogoMarkProps {
  className?: string;
}

/**
 * Geometric KaaryaMatch monogram emblem: a rising dual-vector "K" anchored on
 * a solid trust pillar inside a deep-emerald-to-cyan squircle badge.
 */
export function LogoMark({ className }: LogoMarkProps) {
  const gradId = React.useId().replace(/:/g, "");
  const sheenId = `${gradId}-sheen`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-7 w-7 shrink-0 drop-shadow-[0_1px_2px_rgba(11,107,99,0.28)]", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#075952" />
          <stop offset="52%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={sheenId} x1="0" y1="0" x2="0" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${gradId})`} />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke={`url(#${sheenId})`} strokeWidth="1.5" />
      <rect x="17" y="15" width="8.5" height="34" rx="4.25" fill="#FFFFFF" />
      <path
        d="M29.5 32.5L43 17.5C44.5 15.8 47.1 15.7 48.7 17.2C50.3 18.7 50.4 21.3 48.9 22.9L36.5 36.6L29.5 32.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M29.2 31.4L36.8 29.8L48.7 42.4C50.2 44 50.1 46.6 48.5 48.1C46.9 49.6 44.3 49.5 42.8 47.9L29.2 31.4Z"
        fill="#CCFBF1"
      />
      <circle cx="46.5" cy="19.5" r="3.2" fill="#5EEAD4" />
    </svg>
  );
}

interface BrandWordmarkProps {
  markClassName?: string;
  textClassName?: string;
  className?: string;
}

/**
 * Full KaaryaMatch brand lockup combining the monogram mark and two-tone wordmark.
 */
export function BrandWordmark({
  markClassName,
  textClassName,
  className,
}: BrandWordmarkProps) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 sm:gap-2.5", className)}>
      <LogoMark className={markClassName} />
      <span
        className={cn(
          "truncate text-[16.5px] font-bold leading-none tracking-[-0.03em] text-foreground",
          textClassName
        )}
      >
        Kaarya<span className="brand-gradient-text">Match</span>
      </span>
    </span>
  );
}
