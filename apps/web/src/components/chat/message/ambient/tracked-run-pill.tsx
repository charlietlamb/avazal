import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { useQuery } from "@tanstack/react-query";
import { runQuery } from "@/agents/agents-queries";
import { RunStateMark } from "@/components/agents/run-state-mark";
import { AmbientChip } from "@/components/chat/message/ambient/ambient-chip";
import { AmbientRunPill } from "@/components/chat/message/ambient/ambient-run-pill";

export function TrackedRunPill({ runId }: { readonly runId: AgentRunId }) {
  const run = useQuery({
    ...runQuery(runId),
    select: (detail) => detail.run,
  }).data;
  if (run === undefined) {
    return (
      <AmbientChip
        data-ambient-pill="working"
        lead={<RunStateMark size={10} state="working" />}
      >
        Working
      </AmbientChip>
    );
  }
  return <AmbientRunPill run={run} />;
}
