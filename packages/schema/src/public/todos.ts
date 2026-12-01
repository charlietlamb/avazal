import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatSurfacesApi } from "../api/chat/surfaces";
import { SlackMemberId } from "../chat/ids";
import { AssignedTodo } from "../chat/surfaces";
import { AgentAuthentication } from "./agent-authentication";
import { WorkspaceRef } from "./chat";
import { endpointOf, rpcFrom, rpcList } from "./rpc";
import { ListItemRef } from "./surfaces";

const ITEM =
  "conversationId, fileId and itemId come from todos_mine or lists_get.";

export class PublicTodosApi extends HttpApiGroup.make("todos")
  .add(
    rpcList("todos", "mine", endpointOf(ChatSurfacesApi, "todos"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my todos",
      description:
        "Slack List items assigned to you across the lists you can see in a workspace, most recently updated first. Open items only unless includeDone is true. Each has the conversationId, fileId and itemId the todo and list item tools take; read one in full with lists_item. workspaceId comes from workspaces_list.",
      item: AssignedTodo,
      filters: {
        ...WorkspaceRef.fields,
        includeDone: Schema.optional(Schema.Boolean),
      },
    })
  )
  .add(
    rpcFrom("todos", "complete", endpointOf(ChatSurfacesApi, "updateTask"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Mark a todo done or not done",
      description: `Ticks a Slack List item's done checkbox, or unticks it when done is false, and returns the item. Fails with ChatRejected when the list has no done checkbox; then set its status with lists_item_update. ${ITEM}`,
    }).setPayload(
      Schema.Struct({
        ...ListItemRef.fields,
        done: Schema.optionalWith(Schema.Boolean, { default: () => true }),
      })
    )
  )
  .add(
    rpcFrom("todos", "assign", endpointOf(ChatSurfacesApi, "updateTask"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Assign a todo",
      description: `Sets who a Slack List item is assigned to, replacing anyone assigned before; an empty memberIds unassigns it. memberIds are Slack member ids from people_list or the list's members. Fails with ChatRejected when the list has no assignee field. ${ITEM}`,
    }).setPayload(
      Schema.Struct({
        ...ListItemRef.fields,
        memberIds: Schema.Array(SlackMemberId),
      })
    )
  )
  .middleware(AgentAuthentication) {}
