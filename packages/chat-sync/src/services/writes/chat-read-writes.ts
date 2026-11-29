import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Effect, Option } from "effect";
import { storedMessage } from "../ingest/stored-message";
import type { ChatWritesShape } from "./chat-writes";
import { WriteContext } from "./write-context";

export const readWrites = Effect.gen(function* () {
  const context = yield* WriteContext;
  const lookups = yield* ChatLookups;
  const store = yield* ChatStore;
  const stored = storedMessage(lookups);

  const read: ChatWritesShape["read"] = (session, request) =>
    Effect.gen(function* () {
      const writer = yield* context.inConversation(
        session,
        request.conversationId
      );
      const message = yield* stored(writer, request.messageId);
      const { threadRootId } = request;
      if (threadRootId !== undefined) {
        const following = yield* lookups.following(
          writer.viewer.accountId,
          writer.conversationId,
          threadRootId
        );
        return yield* store.apply(writer.workspaceId, [
          {
            _tag: "ThreadStateSet",
            conversationId: writer.conversationExternalId,
            rootId: threadRootId,
            memberId: writer.viewer.memberId,
            following: Option.getOrElse(following, () => false),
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
      if (writer.capabilities.readState === "write+poll") {
        yield* writer
          .run((chat) =>
            chat.markRead(writer.conversationExternalId, request.messageId)
          )
          .pipe(
            Effect.catchTag("Rejected", (error) =>
              Effect.logWarning("provider read cursor not moved").pipe(
                Effect.annotateLogs({ reason: error.reason })
              )
            )
          );
      }
    }).pipe(Effect.withSpan("ChatWrites.read"));

  return { read };
});
