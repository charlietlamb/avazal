import type { HealthState } from "@avazal/schema/deliverability";
import { cn } from "@avazal/ui/lib/utils";
import { HEALTH_STATE_VIEW, type HealthTone } from "@/settings/health-view";

const DOT: Record<HealthTone, string> = {
  ok: "bg-success",
  warning: "bg-warning",
  error: "bg-destructive",
  neutral: "bg-ink-faint",
};

export function HealthStatePill({ state }: { readonly state: HealthState }) {
  const view = HEALTH_STATE_VIEW[state];
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-border bg-selected px-2 font-medium text-ink-secondary text-xs">
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", DOT[view.tone])}
      />
      {view.label}
    </span>
  );
}
