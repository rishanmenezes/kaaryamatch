"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { cn, isSafeExternalUrl } from "@/lib/utils";

interface CompanyLogoProps {
  name: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses = {
  sm: "h-7 w-7 rounded-sm",
  md: "h-10 w-10 rounded-md",
  lg: "h-14 w-14 rounded-lg",
} as const;

const iconClasses = {
  sm: "h-3.5 w-3.5",
  md: "h-5 w-5",
  lg: "h-6 w-6",
} as const;

export function CompanyLogo({
  name,
  logoUrl,
  size = "md",
  className,
}: CompanyLogoProps) {
  const [failed, setFailed] = React.useState(false);
  const validUrl = isSafeExternalUrl(logoUrl) ? logoUrl : null;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden border border-border bg-surface-muted text-foreground-subtle",
        sizeClasses[size],
        className
      )}
    >
      {validUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={validUrl}
          alt={`${name} logo`}
          className="h-full w-full object-contain bg-white p-1"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <Building2 className={iconClasses[size]} aria-hidden="true" />
      )}
    </div>
  );
}
