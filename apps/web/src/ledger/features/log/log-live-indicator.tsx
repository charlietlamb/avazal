import { StatusDot } from "@/ledger/components/status/status-dot";

export function LogLiveIndicator() {
  return (
    <div className="ml-auto flex items-center gap-1.5 pr-2">
      <StatusDot
        className="shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-success)_18%,transparent)]"
        status="live"
      />
      <div className="font-medium text-ink-muted text-xs/4">Live</div>
    </div>
  );
}
