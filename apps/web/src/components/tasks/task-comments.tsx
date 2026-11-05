import type { Task } from "@avazal/schema/tasks";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { SmallOutGlyph } from "@/components/tasks/sheet-icons";
import { TaskCommentComposer } from "@/components/tasks/task-comment-composer";
import { TaskCommentMessage } from "@/components/tasks/task-comment-message";
import { useTasks } from "@/components/tasks/tasks-context";
import { useTaskComments } from "@/components/tasks/use-task-comments";

const NOTE = "px-5 text-ink-faint text-label leading-4.5";

function CommentsSection({
  children,
  count,
  composer,
}: {
  readonly children: ReactNode;
  readonly composer: ReactNode;
  readonly count: number | null;
}) {
  return (
    <section
      className="flex min-h-fit flex-1 flex-col border-border border-t pt-3"
      data-design="todo-comments"
    >
      <h3 className="flex items-center gap-1.5 px-5 pb-1.5">
        <span className="font-medium text-ink text-label leading-5">
          Comments
        </span>
        {count === null || count === 0 ? null : (
          <span className="text-ink-subtle text-label tabular-nums leading-4.5">
            {count}
          </span>
        )}
      </h3>
      {children}
      <span className="flex-1" />
      {composer}
    </section>
  );
}

function CommentsElsewhere({ count }: { readonly count: number | null }) {
  const { source } = useTasks();
  const { capabilities } = useChatDirectory();
  const where = capabilities?.linkOut?.label ?? "the original list";
  return (
    <div className="flex h-8 items-center gap-2 px-5">
      <span className="flex-1 truncate text-ink-muted text-label leading-4.5">
        {count === null || count === 0
          ? `Comments live in ${where}`
          : `${count} ${count === 1 ? "comment" : "comments"} in ${where}`}
      </span>
      <ProviderLinkOut
        className="flex items-center gap-0.5 font-medium text-ink-secondary text-xs leading-4"
        link={source.link}
        look="quiet"
      >
        Open
        <SmallOutGlyph className="text-icon" />
      </ProviderLinkOut>
    </div>
  );
}

function CommentsLoading() {
  return (
    <div className="flex gap-2 px-5 py-1.5" role="status">
      <span className="size-6 shrink-0 rounded-tile bg-alpha-4" />
      <span className="flex flex-col gap-2 pt-1">
        <span className="h-2.5 w-30 rounded-tile bg-alpha-4" />
        <span className="h-2.5 w-60 rounded-tile bg-alpha-4" />
      </span>
    </div>
  );
}

function NativeComments({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const { comments, failed, loading, post } = useTaskComments(task);
  if (failed) {
    return (
      <CommentsSection composer={null} count={task.comments}>
        <CommentsElsewhere count={task.comments} />
      </CommentsSection>
    );
  }
  const composer = (
    <div
      className="sticky bottom-0 bg-panel px-3 pt-2 pb-3"
      data-design="todo-composer"
    >
      <TaskCommentComposer onPost={post} />
    </div>
  );
  if (loading || comments === null) {
    return (
      <CommentsSection composer={composer} count={task.comments}>
        <CommentsLoading />
      </CommentsSection>
    );
  }
  return (
    <WithMembers members={comments.members}>
      <CommentsSection composer={composer} count={comments.messages.length}>
        {comments.messages.length === 0 ? (
          <p className={NOTE}>No comments yet</p>
        ) : (
          comments.messages.map((message) => (
            <TaskCommentMessage key={message.id} message={message} />
          ))
        )}
        {comments.more ? (
          <ProviderLinkOut
            className="mx-5 self-start"
            link={source.link}
            look="quiet"
          >
            More comments in the original list ↗
          </ProviderLinkOut>
        ) : null}
      </CommentsSection>
    </WithMembers>
  );
}

export function TaskComments({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const access = source.capabilities.comments;
  if (access === "none") {
    return null;
  }
  if (access === "native") {
    return <NativeComments task={task} />;
  }
  return (
    <CommentsSection composer={null} count={task.comments}>
      <CommentsElsewhere count={task.comments} />
    </CommentsSection>
  );
}
