import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskCommentAttempt } from "@avazal/schema/tasks/comments";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { TaskCommentComposer } from "@/components/tasks/comments/task-comment-composer";
import { PANE_NOTE } from "@/components/tasks/pane/pane-section";
import { CanvasCommentQuote } from "@/documents/canvas/comments/canvas-comment-quote";
import { canvasCommentsKey } from "@/documents/canvas/comments/canvas-comments-query";
import type { CanvasComments } from "@/documents/canvas/comments/use-canvas-comments";
import type { TaskCommentOutcome } from "@/tasks/api/task-comment-mutations";

export function CanvasNewComment({
  block,
  comments,
}: {
  readonly block: string;
  readonly comments: CanvasComments;
}) {
  const { conversation, key } = comments.target;
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const post = async (
    content: RichText,
    attempt: TaskCommentAttempt
  ): Promise<TaskCommentOutcome> => {
    setFailed(false);
    try {
      const { threadId } = await backend.startCanvasComment(
        key.conversationId,
        key.fileId,
        block,
        content,
        attempt
      );
      await queryClient.invalidateQueries({
        queryKey: canvasCommentsKey(key),
        exact: true,
      });
      comments.open(threadId);
      return "sent";
    } catch {
      setFailed(true);
      return "rejected";
    }
  };
  return (
    <>
      <SidePane.Body className="gap-4 px-5 pt-4 pb-4">
        <CanvasCommentQuote text={block} />
        {failed ? (
          <p className={PANE_NOTE} role="status">
            Couldn’t start the thread in Slack. Try again.
          </p>
        ) : null}
      </SidePane.Body>
      <TaskCommentComposer conversation={conversation} onPost={post} />
    </>
  );
}
