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

const LABELS = Object.values(STATES).map(({ label }) => label);

export function LogLiveIndicator() {
  const state = useLogLiveState();
  const { label, status } = STATES[state];
  return (
    <div className="ml-auto flex items-center gap-1.5 pr-2">
      <StatusDot
        className={cn(
          state === "live" &&
            "shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-success)_18%,transparent)]"
        )}
        status={status}
      />
      <div className="grid font-medium text-ink-muted text-xs/4">
        {LABELS.map((option) => (
          <div
            className={cn(
              "col-start-1 row-start-1",
              option !== label && "invisible"
            )}
            key={option}
          >
            {option}
          </div>
        ))}
      </div>
    </div>
  );
}
