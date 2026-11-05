import { cn } from "@avazal/ui/lib/utils";

export function LegacyStatusDot({
  className,
  color,
}: {
  readonly className?: string;
  readonly color: string;
}) {
  return (
    <span
      className={cn("size-1.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}
