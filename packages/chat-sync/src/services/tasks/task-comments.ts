import type { ChatChange } from "@avazal/chat/domain/changes";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { TaskThread } from "@avazal/chat/ports/chat-provider-types";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import type {
  CanvasCommentStart,
  CanvasCommentStarted,
  CanvasComments,
} from "@avazal/schema/documents/canvas-comments";
import type { Session } from "@avazal/schema/principal";
import type {
  TaskCommentCreate,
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
import { makeTaskCommentReads, TaskCommentRead } from "./task-comment-reads";

export interface TaskCommentsShape {
  readonly canvasThreads: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId
  ) => Effect.Effect<CanvasComments, WriteError>;
  readonly comment: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    input: TaskCommentCreate
  ) => Effect.Effect<ChatMessage, WriteError>;
  readonly comments: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    itemId: ExternalId,
    cursor?: string
  ) => Effect.Effect<TaskComments, WriteError>;
  readonly startCanvasThread: (
    session: Session,
    conversationId: ConversationId,
    fileId: ExternalId,
    input: CanvasCommentStart
  ) => Effect.Effect<CanvasCommentStarted, WriteError>;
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

const FRESH_MS = Duration.toMillis("20 seconds");

export const rememberFresh = <Entry extends { readonly at: number }>(
  entries: ReadonlyMap<string, Entry>,
  key: string,
  entry: Entry
) =>
  new Map(
    [...entries].filter(([, known]) => entry.at - known.at < FRESH_MS)
  ).set(key, entry);

const DRAFT_CLOCK_SKEW_MS = 5000;
const UNSUPPORTED = new Rejected({
  reason: "Comments for this item aren't available here",
});
const STILL_UNKNOWN = new Rejected({
  reason: "Slack hasn't confirmed this comment yet. Check before trying again",
  outcome: "unknown",
});

const keyOf = (writer: Writer, fileId: ExternalId, itemId: ExternalId) =>
  JSON.stringify([writer.workspaceId, writer.viewer.accountId, fileId, itemId]);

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
    const sharedRead = yield* makeTaskCommentReads;

    const withComments = (session: Session, conversationId: ConversationId) =>
      Effect.filterOrFail(
        context.inConversation(session, conversationId),
        (writer) => writer.capabilities.lists || writer.capabilities.canvases,
        () => UNSUPPORTED
      );

    const remember = (key: string, thread: TaskThread) =>
      Effect.flatMap(Clock.currentTimeMillis, (at) =>
        Ref.update(known, (map) => rememberFresh(map, key, { at, thread }))
      );

    const readShared = (
      writer: Writer,
      chat: ChatSession,
      fileId: ExternalId,
      itemId: ExternalId,
      cursor?: string
    ) =>
      sharedRead(
        new TaskCommentRead(
          writer.workspaceId,
          writer.viewer.accountId,
          fileId,
          itemId,
          cursor,
          chat.taskComments === undefined
            ? Effect.fail(UNSUPPORTED)
            : chat.taskComments(fileId, itemId, cursor)
        )
      );

    const fetch = (
      writer: Writer,
      fileId: ExternalId,
      itemId: ExternalId,
      cursor?: string
    ) => writer.run((chat) => readShared(writer, chat, fileId, itemId, cursor));

    const threadFor = (
      writer: Writer,
      fileId: ExternalId,
      itemId: ExternalId
    ) =>
      writer.run((chat) =>
        Effect.gen(function* () {
          const key = keyOf(writer, fileId, itemId);
          const cached = (yield* Ref.get(known)).get(key);
          const now = yield* Clock.currentTimeMillis;
          if (cached !== undefined && now - cached.at < FRESH_MS) {
            return cached.thread;
          }
          return yield* readShared(writer, chat, fileId, itemId).pipe(
            Effect.tap((thread) => remember(key, thread))
          );
        })
      );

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
          ...(thread.continuation === undefined
            ? {}
            : { continuation: thread.continuation }),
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
        const writer = yield* withComments(session, conversationId);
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
        const writer = yield* withComments(session, conversationId);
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

    const findPosted = (
      writer: Writer,
      conversationId: ConversationId,
      fileId: ExternalId,
      itemId: ExternalId,
      clientMessageId: string,
      firstAttemptAt: Date
    ) =>
      Effect.gen(function* () {
        const since = new Date(firstAttemptAt.getTime() - DRAFT_CLOCK_SKEW_MS);
        const { changes, hasMore, target } = yield* writer
          .run((chat) =>
            chat.taskCommentsSince === undefined
              ? Effect.fail(STILL_UNKNOWN)
              : chat.taskCommentsSince(fileId, itemId, since)
          )
          .pipe(Effect.orElseFail(() => STILL_UNKNOWN));
        const message = commentMessages(conversationId, changes).find(
          (candidate) =>
            candidate.clientMessageId === clientMessageId &&
            candidate.author._tag === "Member" &&
            candidate.author.memberId === writer.viewer.memberId
        );
        if (message === undefined && hasMore) {
          return yield* STILL_UNKNOWN;
        }
        const key = keyOf(writer, fileId, itemId);
        const cached = (yield* Ref.get(known)).get(key);
        if (
          message !== undefined &&
          cached !== undefined &&
          !cached.thread.changes.some(
            (change) =>
              change._tag === "MessageUpserted" &&
              change.message.id === message.id
          )
        ) {
          yield* remember(
            key,
            appended(
              cached.thread,
              changes.filter(
                (change) =>
                  (change._tag === "MessageUpserted" &&
                    change.message.id === message.id) ||
                  (change._tag === "ReactionsReplaced" &&
                    change.messageId === message.id)
              )
            )
          );
        }
        return { message, target };
      });

    const comment: TaskCommentsShape["comment"] = (
      session,
      conversationId,
      fileId,
      itemId,
      { content, clientMessageId, firstAttemptAt, retry }
    ) =>
      Effect.gen(function* () {
        const writer = yield* withComments(session, conversationId);
        const key = keyOf(writer, fileId, itemId);
        const reconcile =
          clientMessageId === undefined || firstAttemptAt === undefined
            ? Effect.fail(STILL_UNKNOWN)
            : findPosted(
                writer,
                conversationId,
                fileId,
                itemId,
                clientMessageId,
                firstAttemptAt
              );
        const verified = retry ? yield* reconcile : undefined;
        if (verified?.message !== undefined) {
          return verified.message;
        }
        const cached = (yield* Ref.get(known)).get(key);
        const thread =
          cached?.thread ??
          (verified === undefined
            ? yield* threadFor(writer, fileId, itemId)
            : {
                ...(verified.target ??
                  (yield* writer
                    .run((chat) =>
                      chat.taskCommentTarget === undefined
                        ? Effect.fail(STILL_UNKNOWN)
                        : chat.taskCommentTarget(fileId, itemId)
                    )
                    .pipe(Effect.orElseFail(() => STILL_UNKNOWN)))),
                changes: [],
                nextCursor: null,
              });
        const sent = yield* writer
          .run((chat) =>
            chat.commentOnTask === undefined
              ? Effect.fail(UNSUPPORTED)
              : chat.commentOnTask(thread, content, clientMessageId)
          )
          .pipe(
            Effect.tap((saved) =>
              cached === undefined && verified !== undefined
                ? Effect.void
                : remember(key, appended(thread, saved.changes))
            ),
            Effect.flatMap((saved) =>
              Effect.fromNullable(
                commentMessages(conversationId, saved.changes)[0]
              ).pipe(Effect.orElseFail(() => UNSUPPORTED))
            ),
            Effect.catchTag("Rejected", (error) =>
              error.outcome !== "unknown" || retry
                ? Effect.fail(error)
                : reconcile.pipe(
                    Effect.flatMap(({ message }) =>
                      message === undefined
                        ? Effect.fail(error)
                        : Effect.succeed(message)
                    ),
                    Effect.orElseFail(() => error)
                  )
            )
          );
        return sent;
      }).pipe(
        Effect.withSpan("TaskComments.comment"),
        Effect.annotateLogs({ conversationId, fileId, itemId })
      );

    const canvasThreads: TaskCommentsShape["canvasThreads"] = (
      session,
      conversationId,
      fileId
    ) =>
      Effect.gen(function* () {
        const writer = yield* withComments(session, conversationId);
        return yield* writer.run((chat) =>
          chat.canvasComments === undefined
            ? Effect.fail(UNSUPPORTED)
            : chat.canvasComments(fileId)
        );
      }).pipe(
        Effect.withSpan("TaskComments.canvasThreads"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    const startCanvasThread: TaskCommentsShape["startCanvasThread"] = (
      session,
      conversationId,
      fileId,
      { block, ...input }
    ) =>
      Effect.gen(function* () {
        const writer = yield* withComments(session, conversationId);
        const threadId = yield* writer.run((chat) =>
          chat.startCanvasComment === undefined
            ? Effect.fail(UNSUPPORTED)
            : chat.startCanvasComment(fileId, block)
        );
        const message = yield* comment(
          session,
          conversationId,
          fileId,
          threadId,
          input
        );
        return { threadId, message };
      }).pipe(
        Effect.withSpan("TaskComments.startCanvasThread"),
        Effect.annotateLogs({ conversationId, fileId })
      );

    return TaskCommentsService.of({
      canvasThreads,
      comment,
      comments,
      startCanvasThread,
      thread,
    });
  })
);
