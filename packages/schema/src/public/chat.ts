import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi } from "../api/chat/read";
import { ChatWorkspacesApi } from "../api/chat/workspaces";
import { SidebarRow, SidebarScope } from "../chat/api/read";
import { WorkspaceConnection } from "../chat/api/workspaces";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

export const ConversationRef = Schema.Struct({
  conversationId: ConversationId,
});

export class PublicWorkspacesApi extends HttpApiGroup.make("workspaces")
  .add(
    rpcList("workspaces", "list", endpointOf(ChatWorkspacesApi, "list"), {
      scope: "chat:read",
      risk: "read",
      summary: "List connected chat workspaces",
      description:
        "Slack workspaces connected to Avazal, with their ids, ordered by name.",
      item: WorkspaceConnection,
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicConversationsApi extends HttpApiGroup.make("conversations")
  .add(
    rpcList("conversations", "list", endpointOf(ChatReadApi, "sidebar"), {
      scope: "chat:read",
      risk: "read",
      summary: "List channels and DMs",
      description:
        "Channels and direct messages in a workspace with unread state, most recently active first.",
      item: SidebarRow,
      filters: {
        workspaceId: ChatWorkspaceId,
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
    }).setPayload(ConversationRef)
  )
  .middleware(AgentAuthentication) {}
