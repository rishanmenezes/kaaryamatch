import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] font-medium leading-4 tracking-[0.01em] whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        neutral:
          "border-border bg-muted text-muted-foreground",
        outline:
          "border-border-strong bg-transparent text-foreground-muted",
        accent:
          "border-accent-border bg-accent-soft text-accent",
        warning:
          "border-warning-border bg-warning-soft text-warning",
        danger:
          "border-danger-border bg-danger-soft text-danger",
        solid:
          "border-transparent bg-primary text-primary-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
