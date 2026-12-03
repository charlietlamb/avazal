import { ChatRealtime } from "@avazal/chat/services/realtime";
import { PresencePoll } from "@avazal/chat-sync/services/directory/poll-presence";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ReadAllWorkspaceNotFound } from "@avazal/schema/api/chat/realtime";
import { CurrentMember } from "@avazal/schema/principal";
import { rtmRequest } from "@avazal/slack/transport/rtm-relay";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { found, notFound } from "../../http/api-errors";

export const RealtimeApiLive = HttpApiBuilder.group(
  AvazalApi,
  "realtime",
  (handlers) =>
    Effect.gen(function* () {
      const realtime = yield* ChatRealtime;
      const presence = yield* PresencePoll;
      const writes = yield* ChatWrites;
      const ingest = yield* ChatIngest;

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
        .handle("slackReadMarked", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(realtime.slackReader(member, payload.workspaceId))
          ).pipe(
            Effect.flatMap(({ teamId, memberId }) =>
              ingest
                .receive(
                  SLACK_PROVIDER_ID,
                  rtmRequest(teamId, memberId, payload.event),
                  { trusted: true }
                )
                .pipe(
                  Effect.catchAll((error) =>
                    Effect.logWarning("slack read mark not ingested").pipe(
                      Effect.annotateLogs({ reason: error._tag })
                    )
                  )
                )
            ),
            Effect.asVoid,
            Effect.withSpan("RealtimeApi.slackReadMarked"),
            Effect.annotateLogs({ workspaceId: payload.workspaceId })
          )
        )
        .handle("readAll", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.readAll(member, payload.workspaceId)
          ).pipe(
            Effect.catchTag(
              "WriteNotFound",
              () => new ReadAllWorkspaceNotFound()
            ),
            Effect.withSpan("RealtimeApi.readAll"),
            Effect.annotateLogs({ workspaceId: payload.workspaceId })
          )
        )
        .handle("read", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.read(member, payload)
          ).pipe(
            Effect.catchTags({
              WriteNotFound: notFound,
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
