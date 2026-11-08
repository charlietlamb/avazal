import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { MessageList } from "@avazal/schema/chat/surfaces";

export const newlyPinned = (
  stored: MessageList,
  changes: readonly ChatChange[]
): readonly ChatChange[] => {
  const knownMessages = new Set(stored.messages.map((message) => message.id));
  const knownFiles = new Set(
    stored.messages.flatMap((message) => message.files.map((file) => file.id))
  );
  return changes.filter((change) => {
    switch (change._tag) {
      case "MessageUpserted":
        return !knownMessages.has(change.message.id);
      case "ReactionsReplaced":
        return !knownMessages.has(change.messageId);
      case "FileUpserted":
        return !knownFiles.has(change.file.id);
      default:
        return true;
    }
  });
};

export const unpinned = (
  conversationExternalId: ExternalId,
  stored: MessageList,
  changes: readonly ChatChange[]
): readonly ChatChange[] => {
  const pinnedNow = new Set(
    changes.flatMap((change) =>
      change._tag === "MessageUpserted" ? [change.message.id] : []
    )
  );
  return stored.messages
    .filter((message) => !pinnedNow.has(message.id))
    .map((message) => ({
      _tag: "MessagePinned",
      conversationId: conversationExternalId,
      messageId: message.id,
      pinned: false,
    }));
};
