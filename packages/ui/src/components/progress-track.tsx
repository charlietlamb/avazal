import { progressScale } from "@avazal/ui/lib/progress-scale";
import { cn } from "@avazal/ui/lib/utils";

export function ProgressTrack({
  className,
  fillClassName,
  value,
}: {
  readonly className: string;
  readonly fillClassName: string;
  readonly value: number;
}) {
  return (
    <span aria-hidden className={cn("block", className)}>
      <span
        className={cn("block h-full origin-left", fillClassName)}
        style={{ transform: progressScale(value) }}
      />
    </span>
  );
}
