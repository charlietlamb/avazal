import type { ChatChange } from "@avazal/chat/changes";
import type { TaskThread } from "@avazal/chat/chat-provider";
import { ExternalId } from "@avazal/schema/chat-ids";

const LIST_FILE = /^F[A-Z0-9]+$/;
const COMMENT_ROOT = "list_record_comment";

export const commentChannel = (fileId: ExternalId): ExternalId | null =>
  LIST_FILE.test(fileId) ? ExternalId.make(`C${fileId.slice(1)}`) : null;

export const commentThread = (fileId: ExternalId, itemId: ExternalId) =>
  ExternalId.make(`${fileId}-${itemId}`);

const isCommentRoot = (change: ChatChange) =>
  change._tag === "MessageUpserted" &&
  change.message.system?._tag === "unknown" &&
  change.message.system.subtype === COMMENT_ROOT;

const aboutMessage = (change: ChatChange): string | null => {
  switch (change._tag) {
    case "MessageUpserted":
      return change.message.id;
    case "ReactionsReplaced":
      return change.messageId;
    default:
      return null;
  }
};

export const taskThreadOf = (
  conversationId: ExternalId,
  changes: readonly ChatChange[],
  more: boolean
): TaskThread | null => {
  const root = changes.find(isCommentRoot);
  if (root?._tag !== "MessageUpserted") {
    return null;
  }
  const rootId = root.message.id;
  return {
    conversationId,
    rootId,
    changes: changes.filter((change) => aboutMessage(change) !== rootId),
    more,
  };
};
