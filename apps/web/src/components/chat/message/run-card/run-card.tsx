import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { isLive } from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { useRunTranscript } from "@/agents/use-run-transcript";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunCardActions } from "@/components/chat/message/run-card/run-card-actions";
import { RunCardBody } from "@/components/chat/message/run-card/run-card-body";
import { useReportSight } from "@/components/chat/message/run-card/run-sight";
import { RunStatusLabel } from "@/objects/runs/run-status-label";

export function RunCard({ run }: { readonly run: RunView }) {
  const transcript = useRunTranscript(run.id).data?.transcript;
  const state = transcript?.state ?? run.state;
  const live = isLive(state);
  const sight = useReportSight(run.id);
  return (
    <div
      className="mt-2 flex max-w-xl flex-col rounded-md bg-fill-card text-xs ring-1 ring-border ring-inset"
      data-run-card={run.id}
      data-run-state={state}
      ref={sight}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 px-2.5">
        <AgentMark harness={run.harness} />
        <span className="font-semibold text-ink text-label leading-4">
          {HARNESS_INFO[run.harness].name}
        </span>
        {run.target === null ? null : (
          <span className="min-w-0 truncate font-mono text-2xs text-ink-subtle">
            {run.target.label}
          </span>
        )}
        <RunStatusLabel
          className="ml-auto"
          from={transcript?.startedAt ?? run.createdAt}
          settledAt={transcript?.updatedAt ?? run.updatedAt}
          size={12}
          state={state}
        />
      </div>
      <RunCardBody live={live} transcript={transcript} />
      <div className="flex h-8 shrink-0 items-center justify-end gap-1 border-border border-t pr-1.5 pl-2.5">
        <RunCardActions live={live} run={run} transcript={transcript} />
      </div>
    </div>
  );
}
