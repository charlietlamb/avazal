import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";

const storedFields = (stored: ChatMessage): IncomingMessage => ({
  id: stored.id,
  sentAt: stored.sentAt,
  author: stored.author,
  kind: stored.kind,
  system: stored.system,
  content: stored.content,
  attachments: stored.attachments,
  thread:
    stored.thread === null
      ? null
      : {
          rootId: stored.thread.rootId,
          replyCount: stored.thread.replyCount,
          replyMemberIds: stored.thread.replyMemberIds,
          latestReplyAt: stored.thread.latestReplyAt,
          broadcast: stored.thread.broadcast,
          locked: stored.thread.locked,
        },
  editedAt: stored.editedAt,
  restricted: stored.restricted,
  fileIds: stored.files.map((file) => file.id),
});

export const contentUpdate = (
  stored: ChatMessage,
  conversationExternalId: IncomingMessage["id"],
  changes: readonly ChatChange[],
  editedAt: Date | null
): readonly ChatChange[] =>
  changes.flatMap((change): readonly ChatChange[] => {
    if (change._tag === "FileUpserted") {
      return [change];
    }
    if (change._tag !== "MessageUpserted" || change.message.id !== stored.id) {
      return [];
    }
    return [
      {
        _tag: "MessageUpserted",
        conversationId: conversationExternalId,
        message: {
          ...storedFields(stored),
          content: change.message.content,
          attachments: change.message.attachments,
          editedAt: change.message.editedAt ?? editedAt,
        },
      },
    ];
  });
