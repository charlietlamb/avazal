import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatWorkspaceId } from "../chat/ids";
import { NewListField, TaskField } from "../tasks/tasks";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";
import { TaskPerson } from "./tasks";

export const PublicList = Schema.Struct({
  ...ItemFields,
  title: Schema.String,
  fields: Schema.optional(Schema.Array(TaskField)).annotations({
    description:
      "Only on lists_get: each field's id, type, role and options, such as a status's choices and a Linear team's labels.",
  }),
  progressStatuses: Schema.optional(Schema.Array(Schema.String)).annotations({
    description:
      "Avazal-only statuses that tasks_update can set on open, checkbox-only Slack Todos. Not Slack fields.",
  }),
  members: Schema.optional(Schema.Array(TaskPerson)).annotations({
    description: "Only on lists_get: the people tasks can be assigned to.",
  }),
}).annotations({
  identifier: "PublicList",
  description:
    "A container of tasks: a Slack List, or a Linear team, saved view or your own issues (linear:mine).",
});
export type PublicList = typeof PublicList.Type;

export class PublicListsApi extends HttpApiGroup.make("lists")
  .add(
    rpcList("lists", "list", {
      scope: "tasks:read",
      risk: "read",
      summary: "List task lists",
      description:
        "Slack Lists and Linear teams, views and your own issues, by title. Read tasks with tasks_list.",
      item: PublicList,
      filters: {
        source: Schema.optional(Schema.Literal("slack", "linear")),
        account: Schema.optional(ChatWorkspaceId).annotations({
          description: "Only this Slack workspace's lists, from accounts_list.",
        }),
        conversation: Schema.optional(PublicId).annotations({
          description:
            "Only Slack Lists in this channel or DM, from conversations_list.",
        }),
      },
    })
  )
  .add(
    rpc("lists", "get", {
      scope: "tasks:read",
      risk: "read",
      summary: "Read a list",
      resource: "lists",
      description:
        "A list's fields with their types, roles and options (statuses, priorities, labels) and the people tasks can be assigned to. id comes from lists_list.",
    })
      .setPayload(Schema.Struct({ id: PublicId }))
      .addSuccess(PublicList)
  )
  .add(
    rpc("lists", "create", {
      scope: "tasks:write",
      risk: "outward",
      summary: "Create a Slack List",
      description:
        "Creates a Slack List with the given fields, adds it as a tab in a channel or DM and posts it there. The list always gets a title field; fields adds more, each with a name and a kind such as select, person, date or checkbox. conversation comes from conversations_list.",
    })
      .setPayload(
        Schema.Struct({
          conversation: PublicId,
          title: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(255)),
          fields: Schema.optionalWith(
            Schema.Array(NewListField).pipe(Schema.maxItems(50)),
            { default: () => [] }
          ),
        })
      )
      .addSuccess(PublicList)
  )
  .middleware(AgentAuthentication) {}
