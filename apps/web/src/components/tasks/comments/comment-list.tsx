import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskActivityRow } from "@/components/tasks/comments/task-activity-row";
import { TaskCommentMessage } from "@/components/tasks/comments/task-comment-message";
import type { ItemComments } from "@/components/tasks/comments/use-item-comments";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";
import { PANE_NOTE, PaneAction } from "@/components/tasks/pane/pane-section";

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

const atOf = (entry: ChatMessage | TaskActivityChange) =>
  "sentAt" in entry ? entry.sentAt.getTime() : entry.at.getTime();

const interleave = (
  messages: readonly ChatMessage[],
  activity: readonly TaskActivityChange[],
  newerComments: boolean
) => {
  const newest = messages.at(-1);
  const shown =
    newerComments && newest
      ? activity.filter((change) => change.at <= newest.sentAt)
      : activity;
  return [...messages, ...shown].sort((a, b) => atOf(a) - atOf(b));
};

const NO_ACTIVITY: readonly TaskActivityChange[] = [];

export function CommentList({
  activity = NO_ACTIVITY,
  comments: thread,
  empty,
  painted,
  unavailableNote,
}: {
  readonly activity?: readonly TaskActivityChange[];
  readonly comments: ItemComments;
  readonly empty: string;
  readonly painted: boolean;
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
    ? interleave(comments.messages, activity, thread.hasMore)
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
          className="-mr-2 flex items-center justify-between gap-2"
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
            : timeline.map((entry) =>
                "sentAt" in entry ? (
                  <TaskCommentMessage key={entry.id} message={entry} />
                ) : (
                  <TaskActivityRow change={entry} key={entry.id} />
                )
              )}
        </WithMembers>
      )}
    </div>
  );
}
