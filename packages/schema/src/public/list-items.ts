import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatSurfacesApi } from "../api/chat/surfaces";
import { Member } from "../chat/chat";
import { TaskCreate, TaskValueUpdate } from "../tasks/tasks";
import { AgentAuthentication } from "./agent-authentication";
import { MessageBody, PublicMessage, withBody } from "./messages";
import { endpointOf, rpcFrom, rpcList } from "./rpc";
import { ListItemRef, SurfaceRef } from "./surfaces";

const VALUES =
  "Values are keyed by field id from lists_get and tagged by kind: Text {rich}, Choices {ids} with option ids from the field, People {ids} with Slack member ids, Date {date} as YYYY-MM-DD, Number {value}, Checkbox {checked}, Link {url}, or Empty to clear.";

const ITEM =
  "conversationId, fileId and itemId come from lists_get or todos_mine.";

export class PublicListItemsApi extends HttpApiGroup.make("listItems")
  .add(
    rpcFrom("lists", "item_create", endpointOf(ChatSurfacesApi, "createTask"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Add an item to a Slack List",
      description: `Adds an item to a Slack List and returns it. Set at least the title field. ${VALUES} conversationId and fileId come from lists_list.`,
    }).setPayload(Schema.Struct({ ...SurfaceRef.fields, ...TaskCreate.fields }))
  )
  .add(
    rpcFrom("lists", "item_update", endpointOf(ChatSurfacesApi, "updateTask"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Change one field of a list item",
      description: `Sets one field of a list item, such as its title, status, due date or a custom field, and returns the item. For done and assignee, todos_complete and todos_assign find the field for you. ${VALUES} ${ITEM}`,
    }).setPayload(
      Schema.Struct({ ...ListItemRef.fields, ...TaskValueUpdate.fields })
    )
  )
  .add(
    rpcFrom("lists", "item_delete", endpointOf(ChatSurfacesApi, "deleteTask"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Delete a list item",
      description: `Deletes an item from a Slack List for everyone. It cannot be undone. ${ITEM}`,
    }).setPayload(ListItemRef)
  )
  .add(
    rpcList(
      "lists",
      "item_comments",
      endpointOf(ChatSurfacesApi, "taskComments"),
      {
        scope: "chat:read",
        risk: "read",
        summary: "Read a list item's comments",
        description: `Every comment on a list item, oldest first, with markdown. ${ITEM}`,
        item: PublicMessage,
        filters: ListItemRef.fields,
        extra: { members: Schema.Array(Member) },
      }
    )
  )
  .add(
    rpcFrom(
      "lists",
      "item_comment",
      endpointOf(ChatSurfacesApi, "commentOnTask"),
      {
        scope: "chat:write",
        risk: "outward",
        summary: "Comment on a list item",
        description: `Posts a comment as you on a list item, visible to everyone with the list. ${ITEM}`,
      }
    ).setPayload(
      withBody(Schema.Struct({ ...ListItemRef.fields, ...MessageBody.fields }))
    )
  )
  .middleware(AgentAuthentication) {}
