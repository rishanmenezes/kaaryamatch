import { Layers, Link2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface SourceBadgeProps {
  sourceName: string | null;
  sourceNames?: string[];
  sourceCount: number;
}

export function SourceBadge({
  sourceName,
  sourceNames,
  sourceCount,
}: SourceBadgeProps) {
  const uniqueNames = Array.from(
    new Set(
      (sourceNames && sourceNames.length > 0
        ? sourceNames
        : sourceName
          ? [sourceName]
          : []
      )
        .map((n) => n.replace(/\s*\(Manual Reference\)\s*/i, "").trim())
        .filter(Boolean)
    )
  );

  if (uniqueNames.length === 0 && sourceCount === 0) {
    return (
      <span className="text-[11px] italic text-foreground-subtle">
        Source pending
      </span>
    );
  }

  const shown = uniqueNames.slice(0, 2);
  const extraCount = Math.max(0, Math.max(uniqueNames.length, sourceCount) - shown.length);
  const fullListTitle = uniqueNames.join(" • ") || sourceName || "Attributed source";

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 text-[11px] text-foreground-subtle"
      title={fullListTitle}
    >
      {shown.map((name) => (
        <span
          key={name}
          className="inline-flex max-w-full items-center gap-1 rounded border border-border bg-surface-muted/60 px-1.5 py-0.5 font-medium text-foreground-muted sm:max-w-[280px]"
        >
          <Link2 className="h-2.5 w-2.5 shrink-0 text-foreground-subtle" aria-hidden="true" />
          <span className="truncate">{name}</span>
        </span>
      ))}
      {extraCount > 0 ? (
        <Badge variant="accent" className="gap-1 px-1.5 py-0 text-[10px] tabular-nums">
          <Layers className="h-2.5 w-2.5" aria-hidden="true" />
          <span>+{extraCount} more</span>
        </Badge>
      ) : null}
    </div>
  );
}
