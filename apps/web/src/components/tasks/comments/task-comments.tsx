import type { Task } from "@avazal/schema/tasks/tasks";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import type { ReactNode } from "react";
import { CommentList } from "@/components/tasks/comments/comment-list";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TaskCommentsMore } from "@/components/tasks/comments/task-comments-more";
import { useTaskComments } from "@/components/tasks/comments/use-task-comments";
import { PANE_NOTE, PaneSection } from "@/components/tasks/pane/pane-section";
import { useTasks } from "@/components/tasks/tasks-context";

const UNAVAILABLE = "Comments aren’t available for this item.";

function PaneBody({ children }: { readonly children: ReactNode }) {
  return (
    <SidePane.Body className="pb-4" data-design="todo-pane-body">
      {children}
    </SidePane.Body>
  );
}

function NativeComments({
  children,
  painted,
  task,
}: {
  readonly children: ReactNode;
  readonly painted: boolean;
  readonly task: Task;
}) {
  const { conversation } = useTasks("conversation");
  const thread = useTaskComments(task);
  return (
    <>
      <PaneBody>
        {children}
        <PaneSection
          action={
            thread.hasMore ? (
              <TaskCommentsMore
                continuation={thread.continuation}
                loading={thread.loadingMore}
                onLoad={thread.loadMore}
              />
            ) : null
          }
          count={thread.comments?.messages.length ?? null}
          label="Comments"
        >
          <CommentList
            comments={thread}
            empty="No comments yet."
            painted={painted}
            unavailableNote={UNAVAILABLE}
          />
        </PaneSection>
      </PaneBody>
      {painted && (
        <div className="shrink-0" hidden={thread.unavailable}>
          <TaskCommentComposer
            conversation={conversation}
            disabled={thread.unavailable || !thread.canWrite}
            key={task.id}
            onPost={thread.post}
          />
        </div>
      )}
    </>
  );
}

export function TaskComments({
  children,
  painted,
  task,
}: {
  readonly children: ReactNode;
  readonly painted: boolean;
  readonly task: Task;
}) {
  const { source } = useTasks("source");
  const access = source.capabilities.comments;
  if (access === "native") {
    return (
      <NativeComments painted={painted} task={task}>
        {children}
      </NativeComments>
    );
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
