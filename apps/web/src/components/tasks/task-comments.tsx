import type { Task } from "@avazal/schema/tasks";
import { plural } from "@avazal/ui/lib/plural";
import { ChatCircleIcon } from "@phosphor-icons/react";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { TaskCommentComposer } from "@/components/tasks/task-comment-composer";
import { TaskCommentMessage } from "@/components/tasks/task-comment-message";
import { useTasks } from "@/components/tasks/tasks-context";
import { useTaskComments } from "@/components/tasks/use-task-comments";

function CommentsElsewhere({ count }: { readonly count: number | null }) {
  const { source } = useTasks();
  const { capabilities } = useChatDirectory();
  const where = capabilities?.linkOut?.label ?? "the original list";
  return (
    <div className="mx-5 flex h-10 items-center gap-2.5 rounded-lg border border-border bg-alpha-2 px-3">
      <ChatCircleIcon className="size-3.5 shrink-0 text-ink-faint" />
      <span className="flex-1 truncate text-ink-body text-label">
        {count === null || count === 0
          ? `Comments live in ${where}`
          : `${plural(count, "comment")} in ${where}`}
      </span>
      <ProviderLinkOut link={source.link} look="quiet">
        Open ↗
      </ProviderLinkOut>
    </div>
  );
}

function NativeComments({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const { comments, failed, loading, post } = useTaskComments(task);
  if (failed) {
    return <CommentsElsewhere count={task.comments} />;
  }
  if (loading || comments === null) {
    return (
      <p className="px-5 text-ink-faint text-label" role="status">
        Loading comments…
      </p>
    );
  }
  return (
    <WithMembers members={comments.members}>
      <div className="flex flex-col gap-1">
        {comments.messages.length === 0 ? (
          <p className="px-5 text-ink-faint text-label">No comments yet</p>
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
      </div>
      <div className="px-4 pt-2">
        <TaskCommentComposer onPost={post} />
      </div>
    </WithMembers>
  );
}

export function TaskComments({ task }: { readonly task: Task }) {
  const { source } = useTasks();
  const access = source.capabilities.comments;
  if (access === "none") {
    return null;
  }
  return (
    <section className="flex flex-col gap-3 border-border border-t pt-4">
      <h3 className="px-5 font-medium text-ink text-label">Comments</h3>
      {access === "native" ? (
        <NativeComments task={task} />
      ) : (
        <CommentsElsewhere count={task.comments} />
      )}
    </section>
  );
}
