import type { HealthState } from "@avazal/schema/deliverability";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { HEALTH_STATE_VIEW } from "@/settings/health-view";

export function HealthStatePill({ state }: { readonly state: HealthState }) {
  const view = HEALTH_STATE_VIEW[state];
  return <StatusPill tone={view.tone}>{view.label}</StatusPill>;
}
