import type { ChatChange } from "@avazal/chat/domain/changes";
import { activityReadTargets } from "@avazal/chat/repositories/activity/activity-read-targets";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import { storedMessage } from "../ingest/stored-message";
import type { ChatWritesShape } from "./chat-writes";
import { WriteContext, WriteNotFound, type Writer } from "./write-context";

const markProviderRead = (
  writer: Writer,
  conversationId: ExternalId,
  messageId: ExternalId
) =>
  writer.capabilities.readState === "write+poll"
    ? writer.run((chat) => chat.markRead(conversationId, messageId))
    : Effect.void;

export const readWrites = Effect.gen(function* () {
  const context = yield* WriteContext;
  const lookups = yield* ChatLookups;
  const store = yield* ChatStore;
  const stored = storedMessage(lookups);
  const targetsOf = yield* activityReadTargets;

  const read: ChatWritesShape["read"] = (session, request) =>
    Effect.gen(function* () {
      const writer = yield* context.inConversation(
        session,
        request.conversationId
      );
      const message = yield* stored(writer, request.messageId);
      const { threadRootId } = request;
      if (threadRootId !== undefined) {
        if ((message.thread?.rootId ?? message.id) !== threadRootId) {
          return yield* new WriteNotFound();
        }
        return yield* store.apply(writer.workspaceId, [
          {
            _tag: "ThreadStateSet",
            conversationId: writer.conversationExternalId,
            rootId: threadRootId,
            memberId: writer.viewer.memberId,
            lastRead: { messageId: request.messageId, at: message.sentAt },
            rewind: request.unread,
            source: "avazal",
          },
        ]);
      }
      yield* store.apply(writer.workspaceId, [
        {
          _tag: "ReadCursorSet",
          conversationId: writer.conversationExternalId,
          memberId: writer.viewer.memberId,
          messageId: request.messageId,
          at: message.sentAt,
          rewind: request.unread,
        },
      ]);
      yield* markProviderRead(
        writer,
        writer.conversationExternalId,
        request.messageId
      ).pipe(
        Effect.catchTag("Rejected", (error) =>
          Effect.logWarning("provider read cursor not moved").pipe(
            Effect.annotateLogs({
              reason: error.reason,
              conversationId: writer.conversationExternalId,
            })
          )
        )
      );
    }).pipe(Effect.withSpan("ChatWrites.read"));

  const readAll: ChatWritesShape["readAll"] = (session, workspaceId) =>
    Effect.gen(function* () {
      const writer = yield* context.inWorkspace(session, workspaceId);
      const { accountId, memberId } = writer.viewer;
      const targets = yield* targetsOf(writer.viewer);
      const conversations = targets.conversations.map(
        ({ conversationId, messageId, at }) =>
          ({
            _tag: "ReadCursorSet",
            conversationId: toExternalId(conversationId),
            messageId: toExternalId(messageId),
            memberId,
            at,
            rewind: false,
          }) satisfies ChatChange
      );
      const threads = targets.threads.map(
        ({ conversationId, messageId, rootId, at }) =>
          ({
            _tag: "ThreadStateSet",
            conversationId: toExternalId(conversationId),
            rootId: toExternalId(rootId),
            memberId,
            lastRead: { messageId: toExternalId(messageId), at },
            rewind: false,
            source: "avazal",
          }) satisfies ChatChange
      );
      const [failed, confirmed] = yield* Effect.partition(
        conversations,
        (change) =>
          markProviderRead(
            writer,
            change.conversationId,
            change.messageId
          ).pipe(
            Effect.tapError((error) =>
              Effect.logWarning("provider read cursor not moved").pipe(
                Effect.annotateLogs({
                  reason: error.reason,
                  conversationId: change.conversationId,
                })
              )
            ),
            Effect.as(change)
          ),
        { concurrency: 4 }
      );
      yield* store.apply(workspaceId, [...confirmed, ...threads], {
        accounts: [{ id: accountId, memberId }],
      });
      return {
        ...(failed.length === 0 ? {} : { conversationsFailed: true as const }),
        threads: threads.map(({ conversationId, rootId, lastRead }) => ({
          conversationId,
          rootId,
          messageId: lastRead.messageId,
        })),
      };
    }).pipe(Effect.withSpan("ChatWrites.readAll"));

  return { read, readAll };
});
