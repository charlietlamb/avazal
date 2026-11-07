import { ChatChannels } from "@avazal/chat-sync/services/chat-channels";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ConversationMembers } from "@avazal/schema/chat/api/channels";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat-errors";
import { journaled } from "./messages/operation";

export const ChatChannelsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatChannels",
  (handlers) =>
    Effect.gen(function* () {
      const channels = yield* ChatChannels;

      return handlers
        .handle("directory", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.directory(member, path.workspaceId, urlParams.query ?? "")
          ).pipe(
            answered("ChatChannelsApi.directory"),
            Effect.annotateLogs(path)
          )
        )
        .handle("create", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.create(member, path.workspaceId, payload)
          ).pipe(answered("ChatChannelsApi.create"), Effect.annotateLogs(path))
        )
        .handle("update", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.update(member, path.conversationId, payload)
          ).pipe(answered("ChatChannelsApi.update"), Effect.annotateLogs(path))
        )
        .handle("act", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.act(member, path.conversationId, path.action)
          ).pipe(answered("ChatChannelsApi.act"), Effect.annotateLogs(path))
        )
        .handle("members", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.members(member, path.conversationId)
          ).pipe(answered("ChatChannelsApi.members"), Effect.annotateLogs(path))
        )
        .handle("invite", ({ path, payload, headers }) =>
          Effect.flatMap(CurrentMember, (member) =>
            journaled(
              member,
              path,
              headers,
              "invite",
              payload,
              ConversationMembers,
              channels.invite(member, path.conversationId, payload.memberIds)
            )
          ).pipe(answered("ChatChannelsApi.invite"), Effect.annotateLogs(path))
        )
        .handle("kick", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.kick(member, path.conversationId, path.memberId)
          ).pipe(answered("ChatChannelsApi.kick"), Effect.annotateLogs(path))
        )
        .handle("openDm", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            channels.openDm(member, path.workspaceId, payload.memberIds)
          ).pipe(answered("ChatChannelsApi.openDm"), Effect.annotateLogs(path))
        );
    })
);
