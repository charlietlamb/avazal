import type { TaskCommentContinuation } from "@avazal/schema/tasks/comments";
import { useNow } from "@/agents/use-now";
import { PaneAction } from "@/components/tasks/pane/pane-section";

export function TaskCommentsMore({
  continuation,
  loading,
  onLoad,
}: {
  readonly continuation: TaskCommentContinuation | undefined;
  readonly loading: boolean;
  readonly onLoad: () => unknown;
}) {
  const now = useNow();
  const waiting = continuation !== undefined && continuation.availableAt > now;
  const label = continuation ? "Load newer" : "Load older";
  return (
    <PaneAction
      disabled={loading || waiting}
      onClick={onLoad}
      title={waiting ? "More comments will be available shortly" : undefined}
    >
      {loading ? "Loading…" : label}
    </PaneAction>
  );
}
