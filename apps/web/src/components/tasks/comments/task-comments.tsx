import type { Task } from "@avazal/schema/tasks/tasks";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import type { ReactNode } from "react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TaskCommentMessage } from "@/components/tasks/comments/task-comment-message";
import { useTaskComments } from "@/components/tasks/comments/use-task-comments";
import { useTasks } from "@/components/tasks/tasks-context";

const NOTE = "text-ink-muted text-xs leading-4.5";

function CommentsSection({
  children,
  count,
}: {
  readonly children: ReactNode;
  readonly count: number | null;
}) {
  return (
    <section
      className="flex shrink-0 flex-col gap-3 px-5 pb-4"
      data-design="todo-comments"
    >
      <h3 className="flex h-5 items-center gap-2">
        <span className="font-medium text-ink-muted text-xs">Comments</span>
        {count === null ? null : (
          <span className="text-2xs text-ink-muted tabular-nums">{count}</span>
        )}
      </h3>
      {children}
    </section>
  );
}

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

function NativeComments({
  children,
  task,
}: {
  readonly children: ReactNode;
  readonly task: Task;
}) {
  const {
    comments,
    unavailable,
    refreshFailed,
    retry,
    loading,
    post,
    hasMore,
    loadingMore,
    loadMoreFailed,
    loadMore,
  } = useTaskComments(task);
  return (
    <>
      <SidePane.Body data-design="todo-pane-body">
        {children}
        <CommentsSection count={comments?.messages.length ?? null}>
          {unavailable && (
            <p className={NOTE}>Comments aren’t available for this item.</p>
          )}
          {!unavailable && refreshFailed && (
            <div
              className="flex min-h-8 items-center justify-between gap-2 text-ink-muted text-xs"
              role="status"
            >
              <span>Couldn’t refresh comments.</span>
              <button
                className="font-medium hover:text-ink"
                onClick={retry}
                type="button"
              >
                Retry
              </button>
            </div>
          )}
          {loading && <CommentsLoading />}
          {hasMore && (
            <div className="flex min-h-8 items-center justify-between gap-2 text-ink-muted text-xs">
              <span>Earlier comments</span>
              <button
                className="font-medium hover:text-ink disabled:opacity-50"
                disabled={loadingMore}
                onClick={loadMore}
                type="button"
              >
                {loadingMore ? "Loading…" : "Load older"}
              </button>
            </div>
          )}
          {loadMoreFailed && (
            <p className={NOTE} role="status">
              Could not load more comments.
            </p>
          )}
          {comments && (
            <WithMembers members={comments.members}>
              {comments.messages.length === 0 ? (
                <p className={NOTE}>No comments yet.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {comments.messages.map((message) => (
                    <TaskCommentMessage key={message.id} message={message} />
                  ))}
                </div>
              )}
            </WithMembers>
          )}
        </CommentsSection>
      </SidePane.Body>
      {!unavailable && <TaskCommentComposer key={task.id} onPost={post} />}
    </>
  );
}

export function TaskComments({
  children,
  task,
}: {
  readonly children: ReactNode;
  readonly task: Task;
}) {
  const { source } = useTasks();
  const access = source.capabilities.comments;
  if (access === "native") {
    return <NativeComments task={task}>{children}</NativeComments>;
  }
  return (
    <SidePane.Body data-design="todo-pane-body">
      {children}
      {access !== "none" && (
        <CommentsSection count={null}>
          <p className={NOTE}>Comments aren’t available for this item.</p>
        </CommentsSection>
      )}
    </SidePane.Body>
  );
}
