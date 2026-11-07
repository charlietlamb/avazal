import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { ScheduledSend } from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Stream } from "effect";
import {
  messageParams,
  threadParams,
} from "../../mapping/messages/post-params";
import { mrkdwnToRichText } from "../../mapping/mrkdwn/mrkdwn";
import { Empty, ScheduledList, ScheduledPost } from "../../schemas/responses";
import { cursorPages } from "../../transport/cursor-pages";
import type { SessionCall } from "../../transport/wire";

const SCHEDULED_PAGE = 100;

export const makeScheduled = (
  call: SessionCall<ChatWriteError>
): Pick<ChatSession, "schedule" | "scheduled" | "unschedule"> => {
  const schedule: ChatSession["schedule"] = (conversationId, request) =>
    Effect.gen(function* () {
      if (request.fileIds.length > 0) {
        return yield* new Rejected({ reason: "files cannot be scheduled" });
      }
      const { result } = yield* call(
        "chat.scheduleMessage",
        {
          channel: conversationId,
          post_at: Math.floor(request.sendAt.getTime() / 1000),
          ...messageParams(request.content),
          ...threadParams(request),
        },
        ScheduledPost
      );
      return {
        id: ExternalId.make(result.scheduled_message_id),
        conversationId,
        threadRootId: request.threadRootId ?? null,
        sendAt: new Date(result.post_at * 1000),
        content: request.content,
      } satisfies ScheduledSend;
    });

  const scheduled = () =>
    Effect.gen(function* () {
      const entries = yield* cursorPages((cursor) =>
        Effect.map(
          call(
            "chat.scheduledMessages.list",
            { limit: SCHEDULED_PAGE, cursor },
            ScheduledList
          ),
          ({ result }) => result
        )
      ).pipe(
        Stream.mapConcat((page) => page.scheduled_messages),
        Stream.runFold(new Map<string, ScheduledSend>(), (all, entry) =>
          all.set(entry.id, {
            id: ExternalId.make(entry.id),
            conversationId: ExternalId.make(entry.channel_id),
            threadRootId: null,
            sendAt: new Date(entry.post_at * 1000),
            content: mrkdwnToRichText(entry.text),
          })
        )
      );
      return [...entries.values()];
    }).pipe(Effect.withSpan("SlackWrites.scheduled"));

  const unschedule = (conversationId: ExternalId, scheduledId: ExternalId) =>
    Effect.asVoid(
      call(
        "chat.deleteScheduledMessage",
        { channel: conversationId, scheduled_message_id: scheduledId },
        Empty
      )
    );

  return { schedule, scheduled, unschedule };
};
