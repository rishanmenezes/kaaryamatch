import { Badge } from "@/components/ui/badge";

interface SampleBadgeProps {
  label?: string;
}

export function SampleBadge({ label = "Sample fixture" }: SampleBadgeProps) {
  return (
    <Badge
      variant="warning"
      title="Illustrative development-only record; not a live vacancy."
    >
      {label}
    </Badge>
  );
}
