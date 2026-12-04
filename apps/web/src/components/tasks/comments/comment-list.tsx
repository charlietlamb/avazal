import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ReactNode } from "react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskActivityRow } from "@/components/tasks/comments/task-activity-row";
import { TaskCommentMessage } from "@/components/tasks/comments/task-comment-message";
import type { ItemComments } from "@/components/tasks/comments/use-item-comments";
import type {
  TaskActivity,
  TaskActivityChange,
} from "@/components/tasks/comments/use-task-activity";
import type { TimelineEntry } from "@/components/tasks/page/page-timeline";
import { PANE_NOTE, PaneAction } from "@/components/tasks/pane/pane-section";

export const ITEM_COMMENTS_UNAVAILABLE =
  "Comments aren’t available for this item.";

function CommentsLoading() {
  return (
    <div className="flex gap-2.5" role="status">
      <span className="size-6 shrink-0 rounded-tile bg-alpha-4" />
      <span className="flex flex-col gap-2 pt-1">
        <span className="h-2.5 w-30 rounded-tile bg-alpha-4" />
        <span className="h-2.5 w-60 rounded-tile bg-alpha-4" />
      </span>
    </div>
  );
}

const paneRows = (timeline: readonly TimelineEntry[]) =>
  timeline.map((entry) =>
    "sentAt" in entry ? (
      <TaskCommentMessage key={entry.id} message={entry} />
    ) : (
      <TaskActivityRow change={entry} key={entry.id} />
    )
  );

const atOf = (entry: ChatMessage | TaskActivityChange) =>
  "sentAt" in entry ? entry.sentAt.getTime() : entry.at.getTime();

const itemTimeline = (
  thread: ItemComments,
  messages: readonly ChatMessage[],
  activity: TaskActivity | undefined
) => {
  const changes = activity?.changes ?? [];
  const forward = thread.continuation !== undefined;
  const ceiling = thread.hasMore && forward ? messages.at(-1) : undefined;
  const floor = Math.max(
    Number.NEGATIVE_INFINITY,
    ...[
      thread.hasMore && !forward ? messages.at(0) : undefined,
      activity?.hasMore ? changes.at(-1) : undefined,
    ].flatMap((entry) => (entry ? [atOf(entry)] : []))
  );
  return [
    ...messages,
    ...changes.filter((change) => !ceiling || change.at <= ceiling.sentAt),
  ]
    .filter((entry) => atOf(entry) >= floor)
    .sort((a, b) => atOf(a) - atOf(b));
};

export function CommentList({
  activity,
  comments: thread,
  empty,
  painted,
  rows = paneRows,
  unavailableNote,
}: {
  readonly activity?: TaskActivity;
  readonly comments: ItemComments;
  readonly empty: string;
  readonly painted: boolean;
  readonly rows?: (timeline: readonly TimelineEntry[]) => ReactNode;
  readonly unavailableNote: string;
}) {
  const {
    comments,
    continuation,
    loading,
    loadMoreFailed,
    refreshFailed,
    retry,
    retryDisabled,
    retryLabel,
    unavailable,
  } = thread;
  const timeline = comments
    ? itemTimeline(thread, comments.messages, activity)
    : [];
  return (
    <div className="flex flex-col gap-3" data-design="todo-comments">
      {!(unavailable || refreshFailed) && continuation && (
        <p className={PANE_NOTE}>
          Showing earlier comments. Load newer to see the rest.
        </p>
      )}
      {unavailable && <p className={PANE_NOTE}>{unavailableNote}</p>}
      {refreshFailed && (
        <div
          className="-mr-2 flex min-h-8 items-center justify-between gap-2"
          role="status"
        >
          {!unavailable && (
            <span className={PANE_NOTE}>
              {comments?.messages.length
                ? "Couldn’t refresh comments."
                : "Couldn’t load comments."}
            </span>
          )}
          <PaneAction disabled={retryDisabled} onClick={retry}>
            {retryLabel}
          </PaneAction>
        </div>
      )}
      {!unavailable && (loading || !painted) && <CommentsLoading />}
      {!unavailable && loadMoreFailed && (
        <p className={PANE_NOTE} role="status">
          Could not load more comments.
        </p>
      )}
      {painted && !unavailable && comments && (
        <WithMembers members={comments.members}>
          {timeline.length === 0
            ? !(refreshFailed || loading) && (
                <p className={PANE_NOTE}>{empty}</p>
              )
            : rows(timeline)}
        </WithMembers>
      )}
    </div>
  );
}
