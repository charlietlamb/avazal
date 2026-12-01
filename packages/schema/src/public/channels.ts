import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatChannelsApi } from "../api/chat/channels";
import {
  CreateChannelRequest,
  MemberIdsRequest,
  UpdateConversationRequest,
} from "../chat/api/channels";
import { SlackMemberId } from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef, WorkspaceRef } from "./chat";
import type { Risk } from "./risk";
import { endpointOf, rpcFrom } from "./rpc";

const act = <const A extends string>(
  action: A,
  risk: Risk,
  summary: string,
  description: string
) =>
  rpcFrom("conversations", action, endpointOf(ChatChannelsApi, "act"), {
    scope: "chat:write",
    risk,
    summary,
    description: `${description} conversationId comes from conversations_list or conversations_browse.`,
  }).setPayload(ConversationRef);

export class PublicChannelsApi extends HttpApiGroup.make("channels")
  .add(
    rpcFrom("conversations", "create", endpointOf(ChatChannelsApi, "create"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Create a channel",
      description:
        "Creates a Slack channel with you in it. name is lowercase letters, digits, - and _. Set private for a private channel. workspaceId comes from workspaces_list.",
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...CreateChannelRequest.fields })
    )
  )
  .add(
    rpcFrom("conversations", "update", endpointOf(ChatChannelsApi, "update"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Rename a channel or set its topic or purpose",
      description:
        "Changes a channel's name, topic or purpose; fields you leave out stay as they are. conversationId comes from conversations_list.",
    }).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        ...UpdateConversationRequest.fields,
      })
    )
  )
  .add(
    act(
      "join",
      "outward",
      "Join a channel",
      "Joins a public channel. Members see that you joined."
    )
  )
  .add(
    act(
      "leave",
      "outward",
      "Leave a channel",
      "Leaves a channel. Members see that you left."
    )
  )
  .add(
    act(
      "archive",
      "outward",
      "Archive a channel",
      "Archives a channel for everyone in it. Undo with conversations_unarchive."
    )
  )
  .add(
    act(
      "unarchive",
      "outward",
      "Unarchive a channel",
      "Brings an archived channel back for everyone in it."
    )
  )
  .add(
    act(
      "close",
      "inApp",
      "Close a DM",
      "Hides a DM or group DM from your sidebar until someone writes in it again. Nobody else is told."
    )
  )
  .add(
    rpcFrom("conversations", "invite", endpointOf(ChatChannelsApi, "invite"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Add people to a channel",
      description:
        "Adds people to a channel and returns its members. memberIds are Slack member ids from people_list or conversations_members. conversationId comes from conversations_list.",
    }).setPayload(
      Schema.Struct({ ...ConversationRef.fields, ...MemberIdsRequest.fields })
    )
  )
  .add(
    rpcFrom(
      "conversations",
      "remove_member",
      endpointOf(ChatChannelsApi, "kick"),
      {
        scope: "chat:write",
        risk: "outward",
        summary: "Remove someone from a channel",
        description:
          "Removes one person from a channel and returns its remaining members. memberId is a Slack member id from conversations_members.",
      }
    ).setPayload(
      Schema.Struct({ ...ConversationRef.fields, memberId: SlackMemberId })
    )
  )
  .add(
    rpcFrom("conversations", "open_dm", endpointOf(ChatChannelsApi, "openDm"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Open a DM",
      description:
        "Opens, or finds, the DM with one person or the group DM with several, and returns it. Nothing is posted; send with messages_send using its id. memberIds are Slack member ids from people_list. workspaceId comes from workspaces_list.",
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...MemberIdsRequest.fields })
    )
  )
  .middleware(AgentAuthentication) {}
