import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import {
  elapsed,
  isLive,
  liveLine,
  STATE_LABEL,
} from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { useLiveTranscript } from "@/agents/use-live-transcript";
import { useNow } from "@/agents/use-now";
import { useThreadRun } from "@/agents/use-thread-run";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunCardActions } from "@/components/chat/message/run-card/run-card-actions";
import {
  type RunSight,
  useRunHidden,
} from "@/components/chat/message/run-card/run-sight";

function PinnedRun({
  run,
  sight,
}: {
  readonly run: RunView;
  readonly sight: RunSight;
}) {
  const hidden = useRunHidden(sight, run.id);
  const transcript = useLiveTranscript(run);
  const state = transcript?.state ?? run.state;
  const now = useNow();
  if (!(hidden && isLive(state))) {
    return null;
  }
  return (
    <div
      className={cn(
        "absolute inset-x-2.5 top-2 flex h-9 starting:-translate-y-1 items-center gap-2 rounded-md bg-raised pr-1.5 pl-2.5 text-xs shadow-card ring-1 ring-border ring-inset",
        ENTER_MOTION
      )}
      data-run-bar={run.id}
    >
      <AgentMark harness={run.harness} />
      <span className="shrink-0 font-semibold text-ink text-label leading-4">
        {HARNESS_INFO[run.harness].name}
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-muted">
        {transcript === undefined ? STATE_LABEL[state] : liveLine(transcript)}
      </span>
      <span className="shrink-0 pr-1 text-ink-subtle">
        {elapsed(run.createdAt, now)}
      </span>
      <RunCardActions label="Open" run={run} transcript={transcript} />
    </div>
  );
}

export function ThreadRunBar({
  conversationId,
  rootId,
  sight,
}: {
  readonly conversationId: ConversationId;
  readonly rootId: ExternalId;
  readonly sight: RunSight;
}) {
  const run = useThreadRun(conversationId, rootId);
  return (
    <div className="sticky top-0 z-10 h-0">
      {run === undefined ? null : <PinnedRun run={run} sight={sight} />}
    </div>
  );
}
