import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ChatFile, Reaction } from "@avazal/schema/chat/messages/message";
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

const filesOf = (
  changes: readonly ChatChange[]
): ReadonlyMap<string, ChatFile> =>
  new Map(
    changes.flatMap((change) =>
      change._tag === "FileUpserted"
        ? [[change.file.id, change.file] as const]
        : []
    )
  );

export const commentMessages = (
  conversationId: ConversationId,
  changes: readonly ChatChange[]
): TaskComments["messages"] => {
  const reactions = reactionsOf(changes);
  const files = filesOf(changes);
  return changes.flatMap((change) => {
    if (change._tag !== "MessageUpserted") {
      return [];
    }
    const { fileIds, pinned: _pinned, ...fields } = change.message;
    return [
      {
        ...fields,
        conversationId,
        thread: null,
        files: fileIds.flatMap((id) => {
          const file = files.get(id);
          return file === undefined ? [] : [file];
        }),
        reactions: reactions.get(fields.id) ?? [],
        pinned: false,
        deletedAt: null,
      },
    ];
  });
};
