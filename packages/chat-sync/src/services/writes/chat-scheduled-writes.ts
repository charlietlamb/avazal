import { Rejected } from "@avazal/chat/domain/errors";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatScheduledMetadata } from "@avazal/chat/repositories/messages/chat-scheduled-metadata";
import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { Effect } from "effect";
import { deliveredButStale } from "../../domain/write-rejection";
import type { ChatWritesShape } from "./chat-writes";
import { requireOperation, WriteContext } from "./write-context";

export const scheduledWrites = Effect.gen(function* () {
  const context = yield* WriteContext;
  const metadata = yield* ChatScheduledMetadata;
  const lookups = yield* ChatLookups;

  const schedule: ChatWritesShape["schedule"] = (
    session,
    conversationId,
    request
  ) =>
    Effect.gen(function* () {
      const writer = yield* context.inConversation(session, conversationId);
      if (!writer.capabilities.scheduleSend) {
        return yield* new Rejected({
          reason: "Scheduled messages are not available here",
        });
      }
      yield* requireOperation(writer, "schedule");
      const scheduledSend = yield* writer.run((chat) =>
        chat.schedule(writer.conversationExternalId, {
          content: request.content,
          broadcast: request.broadcast,
          fileIds: request.fileIds,
          sendAt: request.sendAt,
          ...(request.threadRootId === undefined
            ? {}
            : { threadRootId: request.threadRootId }),
        })
      );
      const message = {
        id: scheduledSend.id,
        conversationId,
        threadRootId: scheduledSend.threadRootId,
        sendAt: scheduledSend.sendAt,
        content: scheduledSend.content,
      } satisfies ScheduledMessage;
      yield* metadata
        .save(writer.viewer, message, request)
        .pipe(
          deliveredButStale(
            "Scheduled in Slack. Refresh before making another change."
          )
        );
      return message;
    }).pipe(Effect.withSpan("ChatWrites.schedule"));

  const scheduled: ChatWritesShape["scheduled"] = (session, workspaceId) =>
    Effect.gen(function* () {
      const writer = yield* context.inWorkspace(session, workspaceId);
      if (!writer.capabilities.scheduleSend) {
        return [];
      }
      const snapshot = yield* metadata.snapshot(writer.viewer);
      const sends = yield* writer.run((chat) => chat.scheduled());
      yield* metadata.prune(
        writer.viewer,
        snapshot,
        sends.map((entry) => entry.id)
      );
      const ids = yield* lookups.conversationIds(
        writer.viewer.accountId,
        sends.map((entry) => entry.conversationId)
      );
      const messages = sends.flatMap((entry): readonly ScheduledMessage[] => {
        const conversationId = ids.get(entry.conversationId);
        return conversationId === undefined
          ? []
          : [
              {
                id: entry.id,
                conversationId,
                threadRootId: entry.threadRootId,
                threadUnknown: entry.threadRootId === null,
                sendAt: entry.sendAt,
                content: entry.content,
              },
            ];
      });
      return yield* metadata.merge(writer.viewer, messages);
    }).pipe(Effect.withSpan("ChatWrites.scheduled"));

  const unschedule: ChatWritesShape["unschedule"] = (
    session,
    conversationId,
    scheduledId
  ) =>
    Effect.gen(function* () {
      const writer = yield* context.inConversation(session, conversationId);
      yield* requireOperation(writer, "schedule");
      yield* writer.run((chat) =>
        chat.unschedule(writer.conversationExternalId, scheduledId)
      );
      yield* metadata
        .remove(writer.viewer, conversationId, scheduledId)
        .pipe(
          deliveredButStale(
            "Canceled in Slack. Refresh to update the local schedule."
          )
        );
    }).pipe(Effect.withSpan("ChatWrites.unschedule"));

  return { schedule, scheduled, unschedule };
});
