import {
  type ChatProviderError,
  type ChatWriteError,
  Rejected,
} from "@avazal/chat/domain/errors";
import { isCommentRootSubtype } from "@avazal/chat/domain/messages/comment-root";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskCommentThread } from "@avazal/schema/tasks/comments";
import { Effect, Option, Schema } from "effect";
import { historyChanges } from "../../mapping/history/from-history";
import { toId } from "../../mapping/ids";
import {
  commentChannel,
  commentThread,
  taskThreadOf,
} from "../../mapping/tasks/task-comments";
import { isTs } from "../../mapping/ts";
import type { CommentRoots } from "../../schemas/lists/list-comments";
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
        return { changes: [], hasMore: true, target: null };
      }
      const record = commentThread(fileId, itemId);
      const result = yield* read(
        channel,
        record,
        (since.getTime() / 1000).toFixed(3)
      );
      const root =
        result.messages.find((message) => isCommentRootSubtype(message.subtype))
          ?.ts ??
        result.messages.find((message) => message.thread_ts !== undefined)
          ?.thread_ts;
      const rootId = root !== undefined && isTs(root) ? toId(root) : null;
      const thread = taskThreadOf(
        channel,
        historyChanges(channel, result.messages),
        null,
        rootId ?? record
      );
      return {
        changes: thread?.changes ?? [],
        hasMore: result.has_more === true || Option.isSome(nextCursor(result)),
        target: rootId === null ? null : { conversationId: channel, rootId },
      };
    });

export const taskCommentTarget =
  (
    history: (
      channel: ExternalId
    ) => Effect.Effect<typeof CommentRoots.Type, ChatProviderError>
  ): NonNullable<ChatSession["taskCommentTarget"]> =>
  (fileId, itemId) =>
    Effect.gen(function* () {
      const channel = commentChannel(fileId);
      if (channel === null) {
        return yield* NO_COMMENTS;
      }
      if (isTs(itemId)) {
        return { conversationId: channel, rootId: itemId };
      }
      const { messages } = yield* history(channel);
      const root = messages.find(
        (message) => message?.slack_list.list_record_id === itemId
      )?.ts;
      const rootId = root !== undefined && isTs(root) ? toId(root) : null;
      return rootId === null
        ? yield* NO_COMMENTS
        : { conversationId: channel, rootId };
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
  ) => Effect.Effect<ChangePage, ChatWriteError>;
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
      return thread === null
        ? yield* NO_COMMENTS
        : {
            ...thread,
            ...(page.continuation === undefined
              ? {}
              : { continuation: page.continuation }),
          };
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
      return thread
        ? {
            ...thread,
            hasMore: page.hasMore,
            ...(page.continuation === undefined
              ? {}
              : { continuation: page.continuation }),
          }
        : yield* NO_COMMENTS;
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
