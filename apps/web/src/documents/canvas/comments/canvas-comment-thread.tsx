import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskCommentAttempt } from "@avazal/schema/tasks/comments";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useQueryClient } from "@tanstack/react-query";
import { CommentList } from "@/components/tasks/comments/comment-list";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { TaskCommentsMore } from "@/components/tasks/comments/task-comments-more";
import { useItemComments } from "@/components/tasks/comments/use-item-comments";
import { CanvasCommentQuote } from "@/documents/canvas/comments/canvas-comment-quote";
import { canvasCommentsKey } from "@/documents/canvas/comments/canvas-comments-query";
import type { CanvasComments } from "@/documents/canvas/comments/use-canvas-comments";

export function CanvasCommentThread({
  comments,
  threadId,
}: {
  readonly comments: CanvasComments;
  readonly threadId: ExternalId;
}) {
  const { conversation, key } = comments.target;
  const queryClient = useQueryClient();
  const thread = useItemComments(key, threadId, true);
  const quote = comments.threads.find(({ id }) => id === threadId)?.text;
  const post = async (content: RichText, attempt: TaskCommentAttempt) => {
    const outcome = await thread.post(content, attempt);
    if (outcome === "sent") {
      queryClient
        .invalidateQueries({ queryKey: canvasCommentsKey(key), exact: true })
        .catch(() => undefined);
    }
    return outcome;
  };
  return (
    <>
      <SidePane.Body className="gap-4 px-5 pt-4 pb-4">
        {quote === undefined ? null : <CanvasCommentQuote text={quote} />}
        {thread.hasMore ? (
          <div className="-ml-2">
            <TaskCommentsMore
              continuation={thread.continuation}
              loading={thread.loadingMore}
              onLoad={thread.loadMore}
            />
          </div>
        ) : null}
        <CommentList
          comments={thread}
          empty="No replies yet."
          painted
          unavailableNote="This thread isn’t available any more."
        />
      </SidePane.Body>
      {thread.unavailable ? null : (
        <TaskCommentComposer conversation={conversation} onPost={post} />
      )}
    </>
  );
}
