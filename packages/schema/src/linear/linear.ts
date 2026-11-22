import { Schema } from "effect";
import { IsoDay } from "../tasks/tasks";

export const LinearIdentifier = Schema.String.pipe(
  Schema.pattern(/^[A-Z][A-Z0-9]{0,9}-[1-9]\d{0,8}$/),
  Schema.brand("LinearIdentifier")
);
export type LinearIdentifier = typeof LinearIdentifier.Type;
export const isLinearIdentifier = Schema.is(LinearIdentifier);

export const LinearIssueKey = Schema.Union(LinearIdentifier, Schema.UUID);
export type LinearIssueKey = typeof LinearIssueKey.Type;

export const LinearStateType = Schema.Literal(
  "triage",
  "backlog",
  "unstarted",
  "started",
  "completed",
  "canceled"
);
export type LinearStateType = typeof LinearStateType.Type;

export const LinearState = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: LinearStateType,
  color: Schema.String,
});
export type LinearState = typeof LinearState.Type;

export const LinearPriority = Schema.Literal(0, 1, 2, 3, 4);
export type LinearPriority = typeof LinearPriority.Type;

export const LinearLabel = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  color: Schema.String,
});
export type LinearLabel = typeof LinearLabel.Type;

export const LinearUser = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
});
export type LinearUser = typeof LinearUser.Type;

const TeamFields = {
  id: Schema.String,
  key: Schema.String,
  name: Schema.String,
};

export const LinearIssue = Schema.Struct({
  id: Schema.UUID,
  identifier: LinearIdentifier,
  url: Schema.String,
  title: Schema.String,
  description: Schema.NullOr(Schema.String),
  priority: LinearPriority,
  state: LinearState,
  assignee: Schema.NullOr(LinearUser),
  dueDate: Schema.NullOr(IsoDay),
  labels: Schema.Array(LinearLabel),
  team: Schema.Struct(TeamFields),
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type LinearIssue = typeof LinearIssue.Type;

export const LinearTeam = Schema.Struct({
  ...TeamFields,
  states: Schema.Array(LinearState),
  labels: Schema.Array(LinearLabel),
});
export type LinearTeam = typeof LinearTeam.Type;

export const LinearView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  teamId: Schema.NullOr(Schema.String),
});
export type LinearView = typeof LinearView.Type;

export const LinearIssuePage = Schema.Struct({
  issues: Schema.Array(LinearIssue),
  nextCursor: Schema.NullOr(Schema.String),
});
export type LinearIssuePage = typeof LinearIssuePage.Type;

export const LinearWorkspace = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  urlKey: Schema.String,
});
export type LinearWorkspace = typeof LinearWorkspace.Type;
