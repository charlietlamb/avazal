import type { HealthState } from "@avazal/schema/mail/sending/deliverability";
import { Badge } from "@avazal/ui/components/badge/badge";
import { HEALTH_STATE_VIEW } from "@/settings/health/health-view";

export function HealthStatePill({ state }: { readonly state: HealthState }) {
  const view = HEALTH_STATE_VIEW[state];
  return (
    <Badge variant="status">
      <Badge.Dot tone={view.tone} />
      {view.label}
    </Badge>
  );
}
