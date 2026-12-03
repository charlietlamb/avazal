import type { Task } from "@avazal/schema/tasks/tasks";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import type { ReactNode } from "react";
import { CommentList } from "@/components/tasks/comments/comment-list";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TimelineMore } from "@/components/tasks/comments/task-comments-more";
import { useTaskActivity } from "@/components/tasks/comments/use-task-activity";
import { useTaskComments } from "@/components/tasks/comments/use-task-comments";
import { PANE_NOTE, PaneSection } from "@/components/tasks/pane/pane-section";
import { useTasks } from "@/components/tasks/tasks-context";

const UNAVAILABLE = "Comments aren’t available for this item.";

function PaneBody({ children }: { readonly children: ReactNode }) {
  return (
    <SidePane.Body className="pb-4" data-design="todo-pane-body">
      <div className="flex flex-col">{children}</div>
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
  const activity = useTaskActivity(task);
  return (
    <>
      <PaneBody>
        {children}
        <section
          aria-label="Activity"
          className="mx-5 flex flex-col gap-3 border-subtle border-t pt-4 pb-3"
          data-design="todo-pane-section"
        >
          <TimelineMore
            activity={activity}
            className="-ml-2 flex"
            thread={thread}
          />
          <CommentList
            activity={activity}
            comments={thread}
            empty="No comments yet."
            painted={painted}
            unavailableNote={UNAVAILABLE}
          />
        </section>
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
