import type { TaskCommentContinuation } from "@avazal/schema/tasks/comments";
import { useNow } from "@/agents/use-now";
import type { ItemComments } from "@/components/tasks/comments/use-item-comments";
import type { TaskActivity } from "@/components/tasks/comments/use-task-activity";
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

export function TimelineMore({
  activity,
  className,
  thread,
}: {
  readonly activity: TaskActivity;
  readonly className: string;
  readonly thread: ItemComments;
}) {
  if (!(thread.hasMore || activity.hasMore)) {
    return null;
  }
  return (
    <div className={className}>
      <TaskCommentsMore
        continuation={thread.continuation}
        loading={thread.loadingMore || activity.loadingMore}
        onLoad={() =>
          Promise.all([
            thread.hasMore && thread.loadMore(),
            activity.hasMore &&
              thread.continuation === undefined &&
              activity.loadMore(),
          ])
        }
      />
    </div>
  );
}
