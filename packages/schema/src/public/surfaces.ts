import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatSurfacesApi } from "../api/chat/surfaces";
import { DocumentsApi } from "../api/documents";
import { Member } from "../chat/chat";
import { ConversationId, ExternalId } from "../chat/ids";
import { CanvasEntry, SurfaceCreate } from "../chat/surfaces";
import { CanvasCommentStart } from "../documents/canvas-comments";
import { Task, TaskSource } from "../tasks/tasks";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef, WorkspaceRef } from "./chat";
import { MessageBody, PublicMessage, withBody } from "./messages";
import { endpointOf, rpc, rpcFrom, rpcList } from "./rpc";

export const SurfaceRef = Schema.Struct({
  conversationId: ConversationId,
  fileId: ExternalId,
});

export const ListItemRef = Schema.Struct({
  ...SurfaceRef.fields,
  itemId: ExternalId,
});

const CanvasThreadRef = Schema.Struct({
  ...SurfaceRef.fields,
  threadId: ExternalId.annotations({
    description: "A comment thread's id from canvases_comments.",
  }),
});

const CANVAS = "conversationId and fileId come from canvases_list.";

const CANVAS_THREAD =
  "conversationId and fileId come from canvases_list, threadId from canvases_comments or canvases_comment.";

const DirectoryFilters = {
  ...WorkspaceRef.fields,
  conversationId: Schema.optional(ConversationId),
};

const [CanvasCreate, ListCreate] = SurfaceCreate.members;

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
        "Slack Lists in a workspace, or only those in one channel or DM when conversationId is set, by title. Each entry's conversationId and fileId are what lists_get and the list item tools take. workspaceId comes from workspaces_list.",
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
        "A list's fields and every item, read live from Slack. Item values are keyed by field id; each field has a name, a type and a role such as title, done, assignee, due or status. conversationId and fileId come from lists_list or todos_mine.",
    }).setPayload(SurfaceRef)
  )
  .add(
    rpc("lists", "item", {
      scope: "chat:read",
      risk: "read",
      summary: "Read a Slack List item",
      resource: "list-items",
      description:
        "One list item with the list's fields and the item's first page of comments. itemId comes from lists_get or todos_mine; lists_item_comments pages through every comment.",
    })
      .setPayload(ListItemRef)
      .addSuccess(ListItem)
      .addError(endpointOf(ChatSurfacesApi, "tasks").errorSchema)
  )
  .add(
    rpcFrom("lists", "create", endpointOf(ChatSurfacesApi, "createSurface"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Create a Slack List",
      description:
        "Creates a Slack List with the given fields, adds it as a tab in a channel or DM and posts it there. The list always gets a title field; fields adds more, each with a name and a kind such as select, person, date or checkbox. conversationId comes from conversations_list.",
    }).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        title: ListCreate.fields.title,
        fields: ListCreate.fields.fields,
      })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicCanvasesApi extends HttpApiGroup.make("canvases")
  .add(
    rpcList("canvases", "list", endpointOf(ChatSurfacesApi, "canvases"), {
      scope: "documents:read",
      risk: "read",
      summary: "List Slack canvases",
      description:
        "Canvases in a workspace, or only those in one channel or DM when conversationId is set, by title. documentId is set once a canvas is in Avazal's documents. Read one with canvases_get. workspaceId comes from workspaces_list.",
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
        "A canvas as markdown, with the doc_ id documents_get and documents_update take. The first read brings the canvas into Avazal's documents, as opening it in the app does. conversationId and fileId come from canvases_list.",
    }).setPayload(SurfaceRef)
  )
  .add(
    rpcFrom(
      "canvases",
      "create",
      endpointOf(ChatSurfacesApi, "createSurface"),
      {
        scope: "documents:write",
        risk: "outward",
        summary: "Create a Slack canvas",
        description:
          "Creates an empty Slack canvas, adds it as a tab in a channel or DM and posts it there. Read it with canvases_get. conversationId comes from conversations_list.",
      }
    ).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        title: CanvasCreate.fields.title,
      })
    )
  )
  .add(
    rpcFrom(
      "canvases",
      "comments",
      endpointOf(ChatSurfacesApi, "canvasComments"),
      {
        scope: "documents:read",
        risk: "read",
        summary: "List comment threads on a Slack canvas",
        description: `The comment threads on a canvas. Each thread has its id, the canvas text it is attached to, its reply count and the Slack member ids of the people in it. complete is false when Slack returned only some threads. Read a thread with canvases_thread. ${CANVAS}`,
      }
    ).setPayload(SurfaceRef)
  )
  .add(
    rpcList("canvases", "thread", endpointOf(ChatSurfacesApi, "taskComments"), {
      scope: "documents:read",
      risk: "read",
      summary: "Read a canvas comment thread",
      description: `Every comment in one canvas comment thread, oldest first, with markdown. ${CANVAS_THREAD}`,
      item: PublicMessage,
      filters: CanvasThreadRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .add(
    rpcFrom(
      "canvases",
      "comment",
      endpointOf(ChatSurfacesApi, "startCanvasComment"),
      {
        scope: "documents:write",
        risk: "outward",
        summary: "Comment on a Slack canvas",
        description: `Starts a comment thread as you on a passage of a canvas, visible to everyone with the canvas, and returns the new threadId with the comment. block is text copied from the passage in canvases_get's markdown; Slack attaches the comment to the first section containing it. ${CANVAS}`,
      }
    ).setPayload(
      withBody(
        Schema.Struct({
          ...SurfaceRef.fields,
          block: CanvasCommentStart.fields.block.annotations({
            description:
              "Text from the canvas passage to comment on, copied from canvases_get.",
          }),
          ...MessageBody.fields,
        })
      )
    )
  )
  .add(
    rpcFrom("canvases", "reply", endpointOf(ChatSurfacesApi, "commentOnTask"), {
      scope: "documents:write",
      risk: "outward",
      summary: "Reply in a canvas comment thread",
      description: `Posts a reply as you in a canvas comment thread, visible to everyone with the canvas. ${CANVAS_THREAD}`,
    }).setPayload(
      withBody(
        Schema.Struct({ ...CanvasThreadRef.fields, ...MessageBody.fields })
      )
    )
  )
  .middleware(AgentAuthentication) {}
