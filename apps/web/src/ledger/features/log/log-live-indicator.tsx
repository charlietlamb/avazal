import { cn } from "@avazal/ui/lib/utils";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { StatusDot } from "@/ledger/components/status/status-dot";
import {
  type LogLiveState,
  useLogLiveState,
} from "@/ledger/features/log/use-log-events";

const STATES: Readonly<
  Record<
    LogLiveState,
    { readonly label: string; readonly status: SourceStatus }
  >
> = {
  live: { label: "Live", status: "live" },
  paused: { label: "Paused", status: "waiting" },
  offline: { label: "Offline", status: "disconnected" },
};

export function LogLiveIndicator() {
  const state = useLogLiveState();
  const { label, status } = STATES[state];
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <StatusDot
        className={cn(
          state === "live" &&
            "shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-success)_18%,transparent)]"
        )}
        status={status}
      />
      <span className="font-medium text-ink-muted text-xs/4">{label}</span>
    </div>
  );
}
