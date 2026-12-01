import { cn } from "@avazal/ui/lib/utils";
import { PaperPlaneTiltIcon } from "@phosphor-icons/react";

export function RunDm({
  className,
  dm,
}: {
  readonly className?: string;
  readonly dm: string;
}) {
  return (
    <p
      className={cn(
        "relative flex h-6 items-center gap-2 text-ink-body text-label leading-4",
        className
      )}
      data-design="run-dm"
    >
      <PaperPlaneTiltIcon className="size-3.5 shrink-0 text-ink-faint" />
      <span className="min-w-0 truncate">{dm}</span>
    </p>
  );
}
