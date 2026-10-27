import { FILE_CHIP_PROGRESS } from "@avazal/ui/lib/file-chip-styles";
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
      style={{ transform: `scaleX(${Math.min(Math.max(value, 0), 1)})` }}
    />
  );
}
