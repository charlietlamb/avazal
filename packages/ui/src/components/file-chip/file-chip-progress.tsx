import { FILE_CHIP_PROGRESS } from "@avazal/ui/lib/file-chip-styles";
import { progressScale } from "@avazal/ui/lib/progress-scale";
import { cn } from "@avazal/ui/lib/utils";

export function FileChipProgress({
  className,
  value,
}: {
  readonly className?: string;
  readonly value: number;
}) {
  return (
    <span
      aria-hidden
      className={cn(FILE_CHIP_PROGRESS, className)}
      style={{ transform: progressScale(value) }}
    />
  );
}
