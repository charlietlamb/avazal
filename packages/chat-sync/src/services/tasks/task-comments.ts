import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  mentionTargets,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { Session } from "@avazal/schema/principal";
import type {
  TaskComments,
  TaskCommentThread,
} from "@avazal/schema/tasks/comments";
import { Clock, Context, Duration, Effect, Layer, Ref } from "effect";
import {
  WriteContext,
  type WriteError,
  type Writer,
} from "../writes/write-context";
import { commentMessages } from "./task-comment-messages";

export interface TaskCommentsShape {
  readonly comment: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    content: RichText
  ) => Effect.Effect<ChatMessage, WriteError>;
  readonly comments: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    cursor?: string
  ) => Effect.Effect<TaskComments, WriteError>;
  readonly thread: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    page: TaskCommentThread
  ) => Effect.Effect<TaskComments, WriteError>;
}

export class TaskCommentsService extends Context.Tag(
  "@avazal/chat-sync/TaskComments"
)<TaskCommentsService, TaskCommentsShape>() {}

interface Known {
  readonly at: number;
  readonly thread: TaskThread;
}

const FRESH = Duration.seconds(20);
const UNSUPPORTED = new Rejected({
  reason: "Comments for this item aren't available here",
});

const keyOf = (writer: Writer, fileId: ExternalId, itemId: ExternalId) =>
  `${writer.viewer.accountId}:${fileId}:${itemId}`;

const memberIdsOf = (messages: readonly ChatMessage[]) => [
  ...new Set(
    messages.flatMap((message) => [
      ...(message.author._tag === "Member" ? [message.author.memberId] : []),
      ...mentionTargets(message.content),
      ...message.reactions.flatMap((reaction) => reaction.memberIds),
    ])
  ),
];

export const TaskCommentsLive = Layer.effect(
  TaskCommentsService,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const reads = yield* ChatSurfaceReads;
    const known = yield* Ref.make(new Map<string, Known>());

    const inLists = (session: Session, conversationId: ConversationId) =>
      Effect.filterOrFail(
        context.inConversation(session, conversationId),
        (writer) => writer.capabilities.lists,
        () => UNSUPPORTED
      );

    const remember = (key: string, thread: TaskThread) =>
      Effect.flatMap(Clock.currentTimeMillis, (at) =>
        Ref.update(known, (map) => new Map(map).set(key, { at, thread }))
      );

    const fetch = (
      writer: Writer,
      fileId: ExternalId,
      itemId: ExternalId,
      cursor?: string
    ) =>
      writer.run((chat) =>
        chat.taskComments === undefined
          ? Effect.fail(UNSUPPORTED)
          : chat.taskComments(fileId, itemId, cursor)
      );

    const threadFor = (
      writer: Writer,
      fileId: ExternalId,
      itemId: ExternalId
    ) =>
      Effect.gen(function* () {
        const key = keyOf(writer, fileId, itemId);
        const cached = (yield* Ref.get(known)).get(key);
        const now = yield* Clock.currentTimeMillis;
        if (
          cached !== undefined &&
          now - cached.at < Duration.toMillis(FRESH)
        ) {
          return cached.thread;
        }
        return yield* fetch(writer, fileId, itemId).pipe(
          Effect.tap((thread) => remember(key, thread)),
          Effect.catchTag("Rejected", (error) =>
            cached === undefined
              ? Effect.fail(error)
              : Effect.succeed(cached.thread)
          )
        );
      });

    const present = (
      writer: Writer,
      conversationId: ConversationId,
      thread: TaskThread
    ) =>
      Effect.gen(function* () {
        const messages = commentMessages(conversationId, thread.changes);
        return {
          messages,
          members: yield* reads.members(writer.viewer, memberIdsOf(messages)),
          nextCursor: thread.nextCursor,
          hasMore: thread.hasMore ?? thread.nextCursor !== null,
        };
      });

    const comments: TaskCommentsShape["comments"] = (
      session,
      conversationId,
      fileId,
      itemId,
      cursor
    ) =>
      Effect.gen(function* () {
        const writer = yield* inLists(session, conversationId);
        const thread = yield* cursor === undefined
          ? threadFor(writer, fileId, itemId)
          : fetch(writer, fileId, itemId, cursor);
        return yield* present(writer, conversationId, thread);
      }).pipe(
        Effect.withSpan("TaskComments.comments"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    /* The desktop app reads the thread through its own Slack session, which the unlisted-app throttle doesn't limit. */
    const thread: TaskCommentsShape["thread"] = (
      session,
      conversationId,
      fileId,
      itemId,
      page
    ) =>
      Effect.gen(function* () {
        const writer = yield* inLists(session, conversationId);
        const read = yield* writer.run((chat) =>
          chat.taskCommentsFrom === undefined
            ? Effect.fail(UNSUPPORTED)
            : chat.taskCommentsFrom(
                fileId,
                page,
                page.cursor ? itemId : undefined
              )
        );
        if (!page.cursor && (!page.hasMore || page.nextCursor !== null)) {
          yield* remember(keyOf(writer, fileId, itemId), read);
        }
        return yield* present(writer, conversationId, read);
      }).pipe(
        Effect.withSpan("TaskComments.thread"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    const appended = (thread: TaskThread, sent: readonly ChatChange[]) => ({
      ...thread,
      changes: [...thread.changes, ...sent],
    });

    const comment: TaskCommentsShape["comment"] = (
      session,
      conversationId,
      fileId,
      itemId,
      content
    ) =>
      Effect.gen(function* () {
        const writer = yield* inLists(session, conversationId);
        const cached = (yield* Ref.get(known)).get(
          keyOf(writer, fileId, itemId)
        );
        const thread =
          cached?.thread ?? (yield* threadFor(writer, fileId, itemId));
        const sent = yield* writer.run((chat) =>
          chat.commentOnTask === undefined
            ? Effect.fail(UNSUPPORTED)
            : chat.commentOnTask(thread, content)
        );
        yield* remember(
          keyOf(writer, fileId, itemId),
          appended(thread, sent.changes)
        );
        const [message] = commentMessages(conversationId, sent.changes);
        return message ?? (yield* UNSUPPORTED);
      }).pipe(
        Effect.withSpan("TaskComments.comment"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    return TaskCommentsService.of({ comment, comments, thread });
  })
);
