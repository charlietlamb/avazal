import { cn } from "@avazal/ui/lib/utils";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { StatusDot } from "@/ledger/components/status/status-dot";

export const STATUS_LABEL: Readonly<Record<SourceStatus, string>> = {
  live: "Live",
  disconnected: "Disconnected",
  waiting: "Waiting",
};

export function StatusLabel({ status }: { readonly status: SourceStatus }) {
  return (
    <div className="flex items-center gap-1.5">
      <StatusDot status={status} />
      <div
        className={cn(
          "font-medium text-ink-muted text-xs/4",
          status === "disconnected" && "text-destructive"
        )}
      >
        {STATUS_LABEL[status]}
      </div>
    </div>
  );
}
