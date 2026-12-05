import type { Trigger } from "@/ledger/api/contract/trigger";
import { clockTime } from "@/ledger/lib/format-time";

export function TriggerRowStatus({ trigger }: { readonly trigger: Trigger }) {
  if (trigger.status === "failing") {
    return (
      <span className="w-24 shrink-0 text-right font-medium text-destructive text-xs/4">
        Failing
      </span>
    );
  }
  if (trigger.status === "paused") {
    return (
      <span className="w-24 shrink-0 text-right font-medium text-ink-faint text-xs/4">
        Paused
      </span>
    );
  }
  return (
    <span className="w-24 shrink-0 text-right font-mono text-ink-faint text-xs/4">
      {trigger.lastFiredAt ? clockTime(trigger.lastFiredAt) : null}
    </span>
  );
}
