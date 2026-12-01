import { Schema } from "effect";
import { TaskCreate, TaskSource } from "../tasks/tasks";

export const LinearSourceRef = Schema.Union(
  Schema.TaggedStruct("LinearTeam", { teamId: Schema.String }),
  Schema.TaggedStruct("LinearView", { viewId: Schema.String }),
  Schema.TaggedStruct("LinearMine", {})
);
export type LinearSourceRef = typeof LinearSourceRef.Type;

export const linearSourceKey = (ref: LinearSourceRef) => {
  switch (ref._tag) {
    case "LinearTeam":
      return `linear-team:${ref.teamId}`;
    case "LinearView":
      return `linear-view:${ref.viewId}`;
    default:
      return "linear-mine";
  }
};

export const LINEAR_FIELD = {
  title: "title",
  identifier: "identifier",
  team: "team",
  status: "status",
  priority: "priority",
  assignee: "assignee",
  due: "due",
  labels: "labels",
  description: "description",
} as const;

export const LinearSourceSummary = Schema.Struct({
  ref: LinearSourceRef,
  title: Schema.String,
});
export type LinearSourceSummary = typeof LinearSourceSummary.Type;

export const LinearTaskSource = Schema.Struct({
  ...TaskSource.fields,
  ref: LinearSourceRef,
  truncated: Schema.Boolean,
});
export type LinearTaskSource = typeof LinearTaskSource.Type;

export const LinearTaskCreate = Schema.Struct({
  teamId: Schema.String.annotations({
    description: "A team id from linear_teams.",
  }),
  ...TaskCreate.fields,
});
export type LinearTaskCreate = typeof LinearTaskCreate.Type;
