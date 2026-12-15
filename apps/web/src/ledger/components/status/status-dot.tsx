import { Dot } from "@avazal/ui/components/dot";
import { cn } from "@avazal/ui/lib/utils";
import type { SourceStatus } from "@/ledger/api/contract/source";

const DOT: Readonly<Record<SourceStatus, string>> = {
  live: "bg-success",
  disconnected: "bg-destructive",
  waiting: "shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]",
};

export function StatusDot({
  status,
  className,
}: {
  readonly status: SourceStatus;
  readonly className?: string;
}) {
  return (
    <Dot
      className={cn(
        "size-1.5 rounded-[3px] bg-transparent",
        DOT[status],
        className
      )}
    />
  );
}
