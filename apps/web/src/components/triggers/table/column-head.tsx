import { cn } from "@avazal/ui/lib/utils";
import type { Icon } from "@phosphor-icons/react";

export function ColumnHead({
  className = "px-3",
  icon: HeadIcon,
  label,
}: {
  readonly className?: string;
  readonly icon?: Icon;
  readonly label: string;
}) {
  return (
    <span className={cn("flex h-full min-w-0 items-center gap-1.5", className)}>
      {HeadIcon === undefined ? null : (
        <HeadIcon className="size-3 shrink-0 text-icon" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
