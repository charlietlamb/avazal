import { ChatChannels } from "@avazal/chat-sync/services/chat-channels";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ConversationMembers } from "@avazal/schema/chat/api/channels";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answerForMember } from "./member-answer";
import { journaled } from "./messages/operation";

const answer = answerForMember("ChatChannelsApi");

export const ChatChannelsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatChannels",
  (handlers) =>
    Effect.gen(function* () {
      const channels = yield* ChatChannels;

      return handlers
        .handle("directory", ({ path, urlParams }) =>
          answer("directory", path, (member) =>
            channels.directory(member, path.workspaceId, urlParams.query ?? "")
          )
        )
        .handle("create", ({ path, payload }) =>
          answer("create", path, (member) =>
            channels.create(member, path.workspaceId, payload)
          )
        )
        .handle("update", ({ path, payload }) =>
          answer("update", path, (member) =>
            channels.update(member, path.conversationId, payload)
          )
        )
        .handle("act", ({ path }) =>
          answer("act", path, (member) =>
            channels.act(member, path.conversationId, path.action)
          )
        )
        .handle("members", ({ path }) =>
          answer("members", path, (member) =>
            channels.members(member, path.conversationId)
          )
        )
        .handle("invite", ({ path, payload, headers }) =>
          answer("invite", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "invite",
              payload,
              ConversationMembers,
              channels.invite(member, path.conversationId, payload.memberIds)
            )
          )
        )
        .handle("kick", ({ path }) =>
          answer("kick", path, (member) =>
            channels.kick(member, path.conversationId, path.memberId)
          )
        )
        .handle("openDm", ({ path, payload }) =>
          answer("openDm", path, (member) =>
            channels.openDm(member, path.workspaceId, payload.memberIds)
          )
        );
    })
);
