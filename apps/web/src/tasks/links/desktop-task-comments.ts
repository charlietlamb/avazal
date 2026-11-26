import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { ReadListComments } from "@avazal/schema/desktop/slack/slack-list-requests";
import { SendMessage } from "@avazal/schema/desktop/slack/slack-message-requests";
import type { TaskCommentThread } from "@avazal/schema/tasks/comments";
import { Schema } from "effect";
import { askSlack, isRefused } from "@/lib/desktop/ask-slack";
import { desktop } from "@/lib/desktop/desktop";

const CommentRoot = Schema.Struct({
  ts: Schema.String,
  subtype: Schema.Literal("list_record_comment", "document_comment_root"),
});
const isCommentRoot = Schema.is(CommentRoot);
const isSentReply = Schema.is(Schema.Struct({ client_msg_id: Schema.String }));

/* Inside the desktop app the thread is read through its Slack session; elsewhere this answers null and the server reads it. */
export const readTaskCommentThread = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  itemId: ExternalId,
  cursor?: string
): Promise<TaskCommentThread | null> => {
  const call = desktop?.call;
  if (call === undefined) {
    return Promise.resolve(null);
  }
  return askSlack(
    call,
    new ReadListComments({ workspaceId, fileId, itemId, cursor })
  ).catch(() => null);
};

/* Posts into the record's thread through the desktop's Slack session; false means the server should post instead. */
export const commentThroughDesktop = async (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  itemId: ExternalId,
  content: RichText,
  clientMessageId: string,
  retry: boolean
): Promise<boolean> => {
  const call = desktop?.call;
  const thread =
    call === undefined
      ? null
      : await readTaskCommentThread(workspaceId, fileId, itemId);
  const root = thread?.messages.find(isCommentRoot);
  if (call === undefined || root === undefined) {
    return false;
  }
  if (retry) {
    let page = thread;
    while (page !== null) {
      if (
        page.messages.some(
          (message) =>
            isSentReply(message) && message.client_msg_id === clientMessageId
        )
      ) {
        return true;
      }
      if (!page.hasMore) {
        break;
      }
      page =
        page.nextCursor === null
          ? null
          : await readTaskCommentThread(
              workspaceId,
              fileId,
              itemId,
              page.nextCursor
            );
    }
    if (page === null) {
      return false;
    }
  }
  return askSlack(
    call,
    new SendMessage({
      workspaceId,
      conversationId: `C${fileId.slice(1)}`,
      content,
      threadRootId: root.ts,
      broadcast: false,
      clientMessageId,
    })
  ).then(
    () => true,
    (error: unknown) => {
      if (isRefused(error)) {
        return false;
      }
      throw error;
    }
  );
};
