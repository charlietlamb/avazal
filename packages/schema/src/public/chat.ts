import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatChannelsApi } from "../api/chat/channels";
import { ChatReadApi } from "../api/chat/read";
import { ChatWorkspacesApi } from "../api/chat/workspaces";
import { DirectoryChannel } from "../chat/api/channels";
import { SidebarRow, SidebarScope } from "../chat/api/read";
import { WorkspaceConnection } from "../chat/api/workspaces";
import { ChatEmoji, Member } from "../chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackMessageId,
  SlackThreadRootId,
} from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

export const WorkspaceRef = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const ConversationRef = Schema.Struct({
  conversationId: ConversationId,
});

export class PublicWorkspacesApi extends HttpApiGroup.make("workspaces")
  .add(
    rpcList("workspaces", "list", endpointOf(ChatWorkspacesApi, "list"), {
      scope: "chat:read",
      risk: "read",
      summary: "List connected Slack workspaces",
      description:
        "Every Slack workspace connected to Avazal, by name. Each workspace.id is the workspaceId the other chat tools take.",
      item: WorkspaceConnection,
    })
  )
  .add(
    rpcList("workspaces", "emoji", endpointOf(ChatReadApi, "emoji"), {
      scope: "chat:read",
      risk: "read",
      summary: "List a workspace's custom emoji",
      description:
        "The custom emoji a Slack workspace adds to the standard set, by name. Pass a name to messages_react without colons. workspaceId comes from workspaces_list.",
      item: ChatEmoji,
      filters: WorkspaceRef.fields,
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicConversationsApi extends HttpApiGroup.make("conversations")
  .add(
    rpcList("conversations", "list", endpointOf(ChatReadApi, "sidebar"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my channels and DMs",
      description:
        "The channels, DMs and group DMs you are in, with unread and mention counts, most recently active first. workspaceId comes from workspaces_list; each conversation.id is the conversationId the message tools take. scope all includes conversations Avazal has not imported yet.",
      item: SidebarRow,
      filters: {
        ...WorkspaceRef.fields,
        scope: Schema.optional(SidebarScope),
      },
    })
  )
  .add(
    rpcFrom("conversations", "get", endpointOf(ChatReadApi, "conversation"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a channel or DM",
      resource: "conversations",
      description:
        "A channel or DM's name, topic, purpose, member count and creator. conversationId comes from conversations_list or conversations_browse.",
    }).setPayload(ConversationRef)
  )
  .add(
    rpcList(
      "conversations",
      "browse",
      endpointOf(ChatChannelsApi, "directory"),
      {
        scope: "chat:read",
        risk: "read",
        summary: "Browse a workspace's channels",
        description:
          "Public channels in a workspace, including ones you have not joined, with member counts and whether you are in each. query filters by name. Join one with conversations_join. workspaceId comes from workspaces_list.",
        item: DirectoryChannel,
        filters: {
          ...WorkspaceRef.fields,
          query: Schema.optional(Schema.String),
        },
      }
    )
  )
  .add(
    rpcList(
      "conversations",
      "members",
      endpointOf(ChatChannelsApi, "members"),
      {
        scope: "chat:read",
        risk: "read",
        summary: "List a channel's members",
        description:
          "The people in a channel or DM. Each externalId is the Slack member id other tools take as memberId. conversationId comes from conversations_list.",
        item: Member,
        filters: ConversationRef.fields,
      }
    )
  )
  .add(
    rpcFrom(
      "conversations",
      "link",
      endpointOf(ChatReadApi, "conversationLink"),
      {
        scope: "chat:read",
        risk: "read",
        summary: "Get a Slack link to a channel or message",
        description:
          "The Slack permalink for a channel or DM, or for one message in it when messageId is set. Set threadRootId too for a reply inside a thread. Ids come from conversations_list and messages_list.",
      }
    ).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        messageId: Schema.optional(SlackMessageId),
        threadRootId: Schema.optional(SlackThreadRootId),
      })
    )
  )
  .middleware(AgentAuthentication) {}
