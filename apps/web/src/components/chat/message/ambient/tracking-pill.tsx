import { TrackedRunPill } from "@/components/chat/message/ambient/tracked-run-pill";
import { TrackingChip } from "@/components/chat/message/ambient/tracking-chip";
import type { TrackingPill as TrackingPillState } from "@/components/chat/message/ambient/tracking-pill-state";

export function TrackingPill({ pill }: { readonly pill: TrackingPillState }) {
  if (pill.kind === "working") {
    return <TrackedRunPill runId={pill.runId} />;
  }
  return <TrackingChip href={pill.href} kind={pill.kind} label={pill.label} />;
}
