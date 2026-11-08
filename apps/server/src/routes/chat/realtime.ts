import { ChatRealtime } from "@avazal/chat/services/realtime";
import { PresencePoll } from "@avazal/chat-sync/services/directory/poll-presence";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { found } from "../../http/api-errors";

export const RealtimeApiLive = HttpApiBuilder.group(
  AvazalApi,
  "realtime",
  (handlers) =>
    Effect.gen(function* () {
      const realtime = yield* ChatRealtime;
      const presence = yield* PresencePoll;
      const writes = yield* ChatWrites;

      return handlers
        .handle("heartbeat", ({ payload }) =>
          Effect.gen(function* () {
            const beat = yield* realtime.heartbeat(
              yield* CurrentMember,
              payload
            );
            yield* presence.request(beat.due);
            return { workspaces: beat.workspaces };
          }).pipe(Effect.withSpan("RealtimeApi.heartbeat"))
        )
        .handle("typing", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(realtime.typing(member, payload))
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("RealtimeApi.typing"),
            Effect.annotateLogs({ conversationId: payload.conversationId })
          )
        )
        .handle("slackTyping", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(realtime.slackTyping(member, payload))
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("RealtimeApi.slackTyping"),
            Effect.annotateLogs({ workspaceId: payload.workspaceId })
          )
        )
        .handle("slackAgentStatus", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(realtime.slackAgentStatus(member, payload))
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("RealtimeApi.slackAgentStatus"),
            Effect.annotateLogs({ workspaceId: payload.workspaceId })
          )
        )
        .handle("read", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.read(member, payload)
          ).pipe(
            Effect.catchTags({
              WriteNotFound: () => Effect.fail(new HttpApiError.NotFound()),
              Rejected: (error) =>
                Effect.logWarning("chat read not stored").pipe(
                  Effect.annotateLogs({ reason: error.reason })
                ),
            }),
            Effect.withSpan("RealtimeApi.read"),
            Effect.annotateLogs({ conversationId: payload.conversationId })
          )
        );
    })
);
