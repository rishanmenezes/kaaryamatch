import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  headingLevel?: "h1" | "h2";
  className?: string;
}

export function SectionHeader({
  title,
  description,
  actionLabel,
  actionHref,
  headingLevel = "h2",
  className,
}: SectionHeaderProps) {
  const Heading = headingLevel;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="max-w-2xl">
        <Heading
          className={cn(
            "font-semibold tracking-[-0.025em] text-foreground",
            headingLevel === "h1"
              ? "text-2xl sm:text-3xl"
              : "text-xl sm:text-[22px]"
          )}
        >
          {title}
        </Heading>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-foreground-muted">
            {description}
          </p>
        ) : null}
      </div>

      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-accent transition-colors hover:text-accent-hover"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
