import { cn } from "@avazal/ui/lib/utils";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { StatusDot } from "@/ledger/components/status/status-dot";

export const STATUS_LABEL: Readonly<Record<SourceStatus, string>> = {
  live: "Live",
  disconnected: "Disconnected",
  waiting: "Waiting",
};

export function StatusLabel({
  status,
  label = STATUS_LABEL[status],
  labelClassName,
}: {
  readonly label?: string;
  readonly labelClassName?: string;
  readonly status: SourceStatus;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <StatusDot status={status} />
      <div
        className={cn(
          "truncate font-medium text-ink-muted text-xs/4",
          status === "disconnected" && "text-destructive",
          labelClassName
        )}
      >
        {label}
      </div>
    </div>
  );
}
