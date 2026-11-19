import type { ChatChange } from "@avazal/chat/domain/changes";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Task } from "@avazal/schema/tasks/tasks";
import type { CommentRoot } from "../../schemas/lists/list-comments";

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
  nextCursor: string | null,
  continuationRoot?: ExternalId
): TaskThread | null => {
  const root = changes.find(isCommentRoot);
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
