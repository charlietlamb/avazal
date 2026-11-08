import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { DesktopCall } from "@avazal/schema/desktop/desktop";
import type { TaskCommentThread } from "@avazal/schema/tasks/comments";
import { Option, Schema } from "effect";
import { desktop } from "@/lib/desktop/desktop";

const decodeOutcome = Schema.decodeUnknownOption(
  DesktopCall.readSlackListComments.output
);
const decodeSent = Schema.decodeUnknownOption(
  DesktopCall.sendSlackMessage.output
);
const encodeSend = Schema.encodeSync(DesktopCall.sendSlackMessage.input);
const CommentRoot = Schema.Struct({
  ts: Schema.String,
  subtype: Schema.Literal("list_record_comment"),
});
const isCommentRoot = Schema.is(CommentRoot);

/* Inside the desktop app the thread is read through its Slack session; elsewhere this answers null and the server reads it. */
export const readTaskCommentThread = async (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  itemId: ExternalId
): Promise<TaskCommentThread | null> => {
  const call = desktop?.call;
  if (call === undefined) {
    return null;
  }
  const answer = await call("readSlackListComments", {
    workspaceId,
    fileId,
    itemId,
  }).catch(() => null);
  return Option.match(decodeOutcome(answer), {
    onNone: () => null,
    onSome: (outcome) =>
      outcome._tag === "Read"
        ? { messages: outcome.messages, more: outcome.more }
        : null,
  });
};

/* Posts into the record's thread through the desktop's Slack session; false means the server should post instead. */
export const commentThroughDesktop = async (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  itemId: ExternalId,
  content: RichText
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
  const answer = await call(
    "sendSlackMessage",
    encodeSend({
      workspaceId,
      conversationId: `C${fileId.slice(1)}`,
      content,
      threadRootId: root.ts,
      broadcast: false,
      clientMessageId: crypto.randomUUID(),
    })
  ).catch(() => null);
  const outcome = Option.getOrNull(decodeSent(answer));
  if (outcome?._tag === "Unknown") {
    throw new Error(outcome.reason);
  }
  return outcome?._tag === "Sent";
};
