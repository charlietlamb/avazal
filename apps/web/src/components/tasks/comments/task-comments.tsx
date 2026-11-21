import type { Task } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import type { ReactNode } from "react";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TaskCommentMessage } from "@/components/tasks/comments/task-comment-message";
import { useTaskComments } from "@/components/tasks/comments/use-task-comments";
import {
  PANE_ACTION,
  PANE_NOTE,
  PaneSection,
} from "@/components/tasks/pane/pane-section";
import { useTasks } from "@/components/tasks/tasks-context";

const UNAVAILABLE = "Comments aren’t available for this item.";

function PaneBody({ children }: { readonly children: ReactNode }) {
  return (
    <SidePane.Body className="pb-2" data-design="todo-pane-body">
      {children}
    </SidePane.Body>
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
      <PaneBody>
        {children}
        <PaneSection
          action={
            hasMore ? (
              <Button
                disabled={loadingMore}
                onClick={loadMore}
                size="sm"
                variant="quiet"
              >
                {loadingMore ? "Loading…" : "Load older"}
              </Button>
            ) : null
          }
          count={comments?.messages.length ?? null}
          label="Comments"
        >
          <div className="flex flex-col gap-3" data-design="todo-comments">
            {unavailable && <p className={PANE_NOTE}>{UNAVAILABLE}</p>}
            {!unavailable && refreshFailed && (
              <div
                className="flex items-center justify-between gap-2"
                role="status"
              >
                <span className={PANE_NOTE}>Couldn’t refresh comments.</span>
                <button className={PANE_ACTION} onClick={retry} type="button">
                  Retry
                </button>
              </div>
            )}
            {loading && <CommentsLoading />}
            {loadMoreFailed && (
              <p className={PANE_NOTE} role="status">
                Could not load more comments.
              </p>
            )}
            {comments && (
              <WithMembers members={comments.members}>
                {comments.messages.length === 0 ? (
                  <p className={PANE_NOTE}>No comments yet.</p>
                ) : (
                  comments.messages.map((message) => (
                    <TaskCommentMessage key={message.id} message={message} />
                  ))
                )}
              </WithMembers>
            )}
          </div>
        </PaneSection>
      </PaneBody>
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
    <PaneBody>
      {children}
      {access !== "none" && (
        <PaneSection label="Comments">
          <p className={PANE_NOTE}>{UNAVAILABLE}</p>
        </PaneSection>
      )}
    </PaneBody>
  );
}
