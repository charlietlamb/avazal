import type { ChatChange } from "@avazal/chat/domain/changes";
import { isCommentRoot } from "@avazal/chat/domain/messages/comment-root";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Task } from "@avazal/schema/tasks/tasks";
import type { CommentRoot } from "../../schemas/lists/list-comments";
import { isTs } from "../ts";

const FILE_ID = /^F[A-Z0-9]+$/;

export const commentChannel = (fileId: string): ExternalId | null =>
  FILE_ID.test(fileId) ? ExternalId.make(`C${fileId.slice(1)}`) : null;

/* List records thread under "<fileId>-<recordId>"; a canvas section's thread is its Slackbot root, so the item is that root's ts. */
export const commentThread = (fileId: string, itemId: string) =>
  ExternalId.make(isTs(itemId) ? itemId : `${fileId}-${itemId}`);

const isRootChange = (change: ChatChange) =>
  change._tag === "MessageUpserted" && isCommentRoot(change.message.system);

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
  nextCursor: string | null,
  continuationRoot?: ExternalId
): TaskThread | null => {
  const root = changes.find(isRootChange);
  const rootId =
    root?._tag === "MessageUpserted" ? root.message.id : continuationRoot;
  if (rootId === undefined) {
    return null;
  }
  return {
    conversationId,
    rootId,
    changes: changes.filter((change) => aboutMessage(change) !== rootId),
    nextCursor,
  };
};

export interface CommentCounts {
  readonly byItem: ReadonlyMap<string, number>;
  readonly complete: boolean;
}

export const commentCounts = (
  roots: readonly (CommentRoot | null)[],
  complete: boolean
): CommentCounts => {
  const byItem = new Map<string, number>();
  for (const root of roots) {
    if (root !== null) {
      const itemId = root.slack_list.list_record_id;
      byItem.set(itemId, (byItem.get(itemId) ?? 0) + (root.reply_count ?? 0));
    }
  }
  return { complete, byItem };
};

export const withCommentCounts = (
  tasks: readonly Task[],
  counts: CommentCounts | null
): readonly Task[] =>
  counts === null
    ? tasks
    : tasks.map((task) => ({
        ...task,
        comments: counts.byItem.get(task.id) ?? (counts.complete ? 0 : null),
      }));
