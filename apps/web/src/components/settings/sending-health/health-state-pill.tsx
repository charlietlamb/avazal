import type { HealthState } from "@avazal/schema/deliverability";
import { Badge } from "@avazal/ui/components/badge";
import { HEALTH_STATE_VIEW } from "@/settings/health-view";

export function HealthStatePill({ state }: { readonly state: HealthState }) {
  const view = HEALTH_STATE_VIEW[state];
  return (
    <Badge variant="status">
      <Badge.Dot tone={view.tone} />
      {view.label}
    </Badge>
  );
}
