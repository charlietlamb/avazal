import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Reaction } from "@avazal/schema/chat/messages/message";
import type { TaskComments } from "@avazal/schema/tasks/comments";

const reactionsOf = (
  changes: readonly ChatChange[]
): ReadonlyMap<string, readonly Reaction[]> =>
  new Map(
    changes.flatMap((change) =>
      change._tag === "ReactionsReplaced"
        ? [
            [
              change.messageId,
              change.reactions.map((reaction) => ({
                ...reaction,
                count: reaction.memberIds.length,
              })),
            ] as const,
          ]
        : []
    )
  );

export const commentMessages = (
  conversationId: ConversationId,
  changes: readonly ChatChange[]
): TaskComments["messages"] => {
  const reactions = reactionsOf(changes);
  return changes.flatMap((change) => {
    if (change._tag !== "MessageUpserted") {
      return [];
    }
    const { fileIds: _files, pinned: _pinned, ...fields } = change.message;
    return [
      {
        ...fields,
        conversationId,
        thread: null,
        files: [],
        reactions: reactions.get(fields.id) ?? [],
        pinned: false,
        deletedAt: null,
      },
    ];
  });
};
