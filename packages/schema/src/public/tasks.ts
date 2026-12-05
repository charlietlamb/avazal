import { IsoDay } from "@avazal/search/time/iso-day";
import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { UndoToken } from "../agents/runs/events";
import { EffectRejected } from "../ambient/effects";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { FieldValue, FieldValueInput } from "../tasks/tasks";
import { WorkItemId } from "../tasks/work";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId, publicId } from "./ids";
import { Deleted, ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const TaskCreateInput = Schema.Struct({
  conversationId: ConversationId,
  listId: ExternalId.annotations({
    description: "The Slack List to add the task to, in this conversation.",
  }),
  title: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200)),
  messageId: Schema.optional(ExternalId).annotations({
    description: "The message the task is about. The task is linked to it.",
  }),
});
export type TaskCreateInput = typeof TaskCreateInput.Type;

export const TaskPerson = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "Pass this in assignees. Slack members also work in people_get.",
  }),
  name: Schema.String,
}).annotations({ identifier: "TaskPerson" });
export type TaskPerson = typeof TaskPerson.Type;

const Values = Schema.Record({
  key: Schema.String,
  value: FieldValue.annotations({ identifier: "FieldValue" }),
});

export const AgentSelf = Schema.Literal("me", null);
export type AgentSelf = typeof AgentSelf.Type;

const ValueInputs = Schema.Record({
  key: Schema.String,
  value: Schema.Union(
    FieldValueInput.annotations({ identifier: "FieldValueInput" }),
    AgentSelf
  ),
});

const TaskDocument = Schema.Struct({
  id: Schema.String.annotations({
    description: "The attached document, a doc_ id for documents_get.",
  }),
  url: Schema.String,
  name: Schema.NullOr(Schema.String),
});

const PullId = Schema.String.annotations({
  description:
    "A GitHub pull request on the task's branch, as Avazal tracks it. Pass it as development.pullId on tasks_update.",
});

const TaskPull = Schema.Struct({
  id: PullId,
  number: Schema.Int,
  url: Schema.String,
  state: Schema.Literal("open", "closed", "merged"),
});

const TaskDevelopment = Schema.Struct({
  kind: Schema.Literal("branch", "pull"),
  url: Schema.String,
  repository: Schema.String,
  branch: Schema.String,
  pulls: Schema.Array(TaskPull),
  selectedPullId: Schema.NullOr(PullId),
});

export const TaskWork = Schema.Struct({
  id: WorkItemId,
  development: Schema.NullOr(TaskDevelopment),
  documents: Schema.Array(TaskDocument),
  completeOnMerge: Schema.Boolean,
  archived: Schema.Boolean,
}).annotations({
  identifier: "TaskWork",
  description:
    "What Avazal tracks for a Slack List task: its linked branch or pull request, attached documents, whether it completes itself when the pull request merges, and whether it is archived.",
});
export type TaskWork = typeof TaskWork.Type;

export const PublicTask = Schema.Struct({
  ...ItemFields,
  list: Schema.String.annotations({ description: "The list's id." }),
  title: Schema.String,
  done: Schema.NullOr(Schema.Boolean),
  status: Schema.NullOr(Schema.String),
  assignees: Schema.Array(TaskPerson),
  due: Schema.NullOr(IsoDay),
  priority: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  labels: Schema.Array(Schema.String),
  fields: Values.annotations({
    description:
      "Every field's raw value by field id, as lists_get names them.",
  }),
  comments: Schema.NullOr(Schema.NonNegativeInt),
  updatedAt: Schema.NullOr(Schema.Date),
  work: Schema.optional(TaskWork).annotations({
    description: "Only on tasks_get, for Slack List tasks.",
  }),
  undo: Schema.optional(UndoToken).annotations({
    description:
      "Set when tasks_create linked the task to a message, or when tasks_update changed a Slack List task's fields; undoes that change.",
  }),
}).annotations({
  identifier: "PublicTask",
  description:
    "A task in a Slack List or Linear. Common fields are null or empty when the list has no such field.",
});
export type PublicTask = typeof PublicTask.Type;

const COMMON =
  "status and priority take an option's name or id, labels take names or ids, assignees take ids from lists_get members, due is YYYY-MM-DD, description is markdown, and null clears due, priority and description. done sets the done checkbox, or moves the status to a done or to-do status when the list has none.";

export const TaskFields = {
  done: Schema.optional(Schema.Boolean),
  status: Schema.optional(Schema.String),
  assignees: Schema.optional(Schema.Array(Schema.String)),
  due: Schema.optional(Schema.NullOr(IsoDay)),
  priority: Schema.optional(Schema.NullOr(Schema.String)),
  description: Schema.optional(Schema.NullOr(Schema.String)),
  labels: Schema.optional(Schema.Array(Schema.String)),
  fields: Schema.optional(ValueInputs).annotations({
    description:
      'Values by field id, set after the common fields; Agent takes "me" to claim, null to end.',
  }),
};

const TaskTitle = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(255));

export const TaskCreateRequest = Schema.Struct({
  list: publicId({ description: "A list id from lists_list." }),
  title: TaskTitle,
  ...TaskFields,
  about: Schema.optional(PublicId).annotations({
    description:
      "The message the task came from (chcv_…@<ts>) in a Slack List's conversation. The task is linked to it and the creation is undoable.",
  }),
});
export type TaskCreateRequest = typeof TaskCreateRequest.Type;

const DevelopmentChange = Schema.NullOr(
  Schema.Union(
    Schema.String.annotations({
      description: "A GitHub branch or pull request url.",
    }),
    Schema.Struct({
      pullId: Schema.NonEmptyTrimmedString.annotations({
        description: "One of development.pulls[].id from tasks_get.",
      }),
    })
  )
);

export class PublicTasksApi extends HttpApiGroup.make("tasks")
  .add(
    rpcList("tasks", "list", {
      scope: "tasks:read",
      risk: "read",
      summary: "List tasks",
      description:
        "Tasks in one list (from lists_list), or the ones assigned to you across Slack Lists and Linear with assignee: me. Pass list or assignee.",
      item: PublicTask,
      filters: {
        list: Schema.optional(PublicId),
        assignee: Schema.optional(Schema.Literal("me")),
        done: Schema.optional(Schema.Boolean),
        source: Schema.optional(Schema.Literal("slack", "linear")),
        account: Schema.optional(ChatWorkspaceId).annotations({
          description:
            "With assignee: me, only this Slack workspace (from accounts_list).",
        }),
      },
    })
  )
  .add(
    rpc("tasks", "get", {
      scope: "tasks:read",
      risk: "read",
      summary: "Read a task",
      resource: "tasks",
      description:
        "One task with its fields and, for Slack List tasks, the work Avazal tracks for it. id comes from tasks_list.",
    })
      .setPayload(Schema.Struct({ id: PublicId }))
      .addSuccess(PublicTask)
  )
  .add(
    rpc("tasks", "create", {
      scope: "tasks:write",
      risk: "outward",
      summary: "Create a task",
      description: `Adds a task to a list from lists_list (a Slack List, or a Linear team). ${COMMON}`,
    })
      .setPayload(TaskCreateRequest)
      .addSuccess(PublicTask)
      .addError(EffectRejected)
  )
  .add(
    rpc("tasks", "update", {
      scope: "tasks:write",
      risk: "outward",
      summary: "Update a task",
      description: `Changes only what you pass. ${COMMON} On open checkbox-only Slack Todos, status takes In progress, Blocked, or Open when lists_get advertises progressStatuses. These statuses stay in Avazal; done controls the Slack checkbox. Slack List tasks also take development (a branch or pull request url, {pullId} to choose among a branch's pull requests, or null to unlink), completeOnMerge and archived.`,
    })
      .setPayload(
        Schema.Struct({
          id: PublicId,
          title: Schema.optional(TaskTitle),
          ...TaskFields,
          development: Schema.optional(DevelopmentChange),
          completeOnMerge: Schema.optional(Schema.Boolean),
          archived: Schema.optional(Schema.Boolean),
        })
      )
      .addSuccess(PublicTask)
      .addError(EffectRejected)
  )
  .add(
    rpc("tasks", "delete", {
      scope: "tasks:write",
      risk: "outward",
      summary: "Delete a Slack List task",
      description:
        "Deletes a Slack List task for everyone. It cannot be undone. Linear issues are updated, not deleted.",
    })
      .setPayload(Schema.Struct({ id: PublicId }))
      .addSuccess(Deleted)
  )
  .middleware(AgentAuthentication) {}
