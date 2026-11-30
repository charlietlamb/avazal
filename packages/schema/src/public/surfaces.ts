import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatSurfacesApi } from "../api/chat/surfaces";
import { DocumentsApi } from "../api/documents";
import { Member } from "../chat/chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { AssignedTodo, CanvasEntry } from "../chat/surfaces";
import { Task, TaskSource } from "../tasks/tasks";
import { AgentAuthentication } from "./agent-authentication";
import { PublicMessage } from "./messages";
import { endpointOf, rpc, rpcFrom, rpcList } from "./rpc";

const SurfaceRef = Schema.Struct({
  conversationId: ConversationId,
  fileId: ExternalId,
});

const ListItemRef = Schema.Struct({ ...SurfaceRef.fields, itemId: ExternalId });

const DirectoryFilters = {
  workspaceId: ChatWorkspaceId,
  conversationId: Schema.optional(ConversationId),
};

const ListItem = Schema.Struct({
  list: TaskSource.pick("ref", "title", "fields", "link"),
  item: Task,
  members: Schema.Array(Member),
  comments: Schema.NullOr(Schema.Array(PublicMessage)).annotations({
    description:
      "Comments oldest first, or null when Slack does not let Avazal read them.",
  }),
});
export type ListItem = typeof ListItem.Type;

export class PublicListsApi extends HttpApiGroup.make("lists")
  .add(
    rpcList("lists", "list", endpointOf(ChatSurfacesApi, "canvases"), {
      scope: "chat:read",
      risk: "read",
      summary: "List Slack Lists",
      description:
        "Slack Lists in a workspace, or only those in one channel or DM, by title. Read one with lists_get.",
      item: CanvasEntry,
      filters: DirectoryFilters,
    })
  )
  .add(
    rpcFrom("lists", "get", endpointOf(ChatSurfacesApi, "tasks"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a Slack List",
      resource: "lists",
      description:
        "The list's fields and every item, read live from Slack. Item values are keyed by field id; each field has a name and a role such as title, done, assignee, due or status.",
    }).setPayload(SurfaceRef)
  )
  .add(
    rpc("lists", "item", {
      scope: "chat:read",
      risk: "read",
      summary: "Read a Slack List item",
      resource: "list-items",
      description:
        "One item of a Slack List with the list's fields and the item's comments.",
    })
      .setPayload(ListItemRef)
      .addSuccess(ListItem)
      .addError(endpointOf(ChatSurfacesApi, "tasks").errorSchema)
  )
  .middleware(AgentAuthentication) {}

export class PublicTodosApi extends HttpApiGroup.make("todos")
  .add(
    rpcList("todos", "mine", endpointOf(ChatSurfacesApi, "todos"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my todos",
      description:
        "Slack List items assigned to you across the lists you can see in a workspace, most recently updated first. Open items only unless includeDone is true. Read one with lists_item.",
      item: AssignedTodo,
      filters: {
        workspaceId: ChatWorkspaceId,
        includeDone: Schema.optional(Schema.Boolean),
      },
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicCanvasesApi extends HttpApiGroup.make("canvases")
  .add(
    rpcList("canvases", "list", endpointOf(ChatSurfacesApi, "canvases"), {
      scope: "documents:read",
      risk: "read",
      summary: "List Slack canvases",
      description:
        "Canvases in a workspace, or only those in one channel or DM, by title. documentId is set once a canvas is in Avazal's documents. Read one with canvases_get.",
      item: CanvasEntry,
      filters: DirectoryFilters,
    })
  )
  .add(
    rpcFrom("canvases", "get", endpointOf(DocumentsApi, "connectSlack"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read a Slack canvas",
      resource: "canvases",
      description:
        "The canvas as markdown, with the doc_ id documents_get reads. The first read brings the canvas into Avazal's documents, as opening it in the app does.",
    }).setPayload(SurfaceRef)
  )
  .middleware(AgentAuthentication) {}
