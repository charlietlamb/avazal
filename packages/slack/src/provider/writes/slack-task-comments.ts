import { type ChatProviderError, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskCommentThread } from "@avazal/schema/tasks/comments";
import { Effect, Option, Schema } from "effect";
import { historyChanges } from "../../mapping/history/from-history";
import {
  commentChannel,
  commentThread,
  taskThreadOf,
} from "../../mapping/tasks/task-comments";
import { MessagePage } from "../../schemas/responses";
import { nextCursor } from "../../transport/cursor-stream";

const NO_COMMENTS = new Rejected({
  reason: "Comments for this item aren't available here",
});

type TaskCommentMethods = Required<
  Pick<ChatSession, "taskComments" | "taskCommentsFrom" | "commentOnTask">
>;

export const taskCommentsSince =
  (
    read: (
      channel: ExternalId,
      thread: ExternalId,
      oldest: string
    ) => Effect.Effect<MessagePage, ChatProviderError>
  ): NonNullable<ChatSession["taskCommentsSince"]> =>
  (fileId, itemId, since) =>
    Effect.gen(function* () {
      const channel = commentChannel(fileId);
      if (channel === null) {
        return { changes: [], hasMore: true };
      }
      const result = yield* read(
        channel,
        commentThread(fileId, itemId),
        (since.getTime() / 1000).toFixed(3)
      );
      const thread = taskThreadOf(
        channel,
        historyChanges(channel, result.messages),
        null,
        commentThread(fileId, itemId)
      );
      return {
        changes: thread?.changes ?? [],
        hasMore: result.has_more === true || Option.isSome(nextCursor(result)),
      };
    });

const decodePage = Schema.decodeUnknown(MessagePage);

export const makeTaskComments = ({
  replies,
  send,
}: {
  readonly replies: (
    channel: ExternalId,
    root: ExternalId,
    cursor?: string
  ) => ReturnType<ChatSession["replies"]>;
  readonly send: ChatSession["send"];
}): TaskCommentMethods => {
  const taskComments = (
    fileId: ExternalId,
    itemId: ExternalId,
    cursor?: string
  ) =>
    Effect.gen(function* () {
      const channel = commentChannel(fileId);
      if (channel === null) {
        return yield* NO_COMMENTS;
      }
      const root = commentThread(fileId, itemId);
      const page = yield* replies(channel, root, cursor);
      const thread = taskThreadOf(
        channel,
        page.changes,
        Option.getOrNull(page.next),
        cursor === undefined ? undefined : root
      );
      return thread ?? (yield* NO_COMMENTS);
    });

  const taskCommentsFrom = (
    fileId: ExternalId,
    page: TaskCommentThread,
    itemId?: ExternalId
  ) =>
    Effect.gen(function* () {
      const channel = commentChannel(fileId);
      const read = yield* decodePage({ messages: page.messages }).pipe(
        Effect.mapError(() => NO_COMMENTS)
      );
      const thread =
        channel === null
          ? null
          : taskThreadOf(
              channel,
              historyChanges(channel, read.messages),
              page.nextCursor,
              itemId === undefined ? undefined : commentThread(fileId, itemId)
            );
      return thread ? { ...thread, hasMore: page.hasMore } : yield* NO_COMMENTS;
    }).pipe(Effect.withSpan("SlackSession.taskCommentsFrom"));

  return {
    taskComments,
    taskCommentsFrom,
    commentOnTask: (thread, content, clientMessageId) =>
      send(thread.conversationId, {
        broadcast: false,
        clientMessageId,
        content,
        fileIds: [],
        threadRootId: thread.rootId,
      }),
  };
};
