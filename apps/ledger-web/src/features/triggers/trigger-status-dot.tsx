import type { SourceStatus } from "@/api/contract/source";
import type { TriggerStatus } from "@/api/contract/trigger";
import { StatusDot } from "@/components/status/status-dot";

const DOT_STATUS: Readonly<Record<TriggerStatus, SourceStatus>> = {
  on: "live",
  failing: "disconnected",
  paused: "waiting",
};

export function TriggerStatusDot({
  status,
}: {
  readonly status: TriggerStatus;
}) {
  return <StatusDot status={DOT_STATUS[status]} />;
}
