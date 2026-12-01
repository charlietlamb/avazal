import { Schema } from "effect";
import { IsoDay } from "../time/iso-day";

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
}).annotations({
  identifier: "LinearIssue",
  description: "A Linear issue with its state, assignee, labels and team.",
});
export type LinearIssue = typeof LinearIssue.Type;

export const LinearTeam = Schema.Struct({
  ...TeamFields,
  states: Schema.Array(LinearState),
  labels: Schema.Array(LinearLabel),
  members: Schema.Array(LinearUser),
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

const IssueTitle = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(255));

const IssueEdits = {
  description: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.maxLength(100_000)))
  ),
  stateId: Schema.optional(Schema.String),
  assigneeId: Schema.optional(Schema.NullOr(Schema.String)),
  priority: Schema.optional(LinearPriority),
  dueDate: Schema.optional(Schema.NullOr(IsoDay)),
  labelIds: Schema.optional(Schema.Array(Schema.String)),
};

export const LinearIssueUpdate = Schema.Struct({
  title: Schema.optional(IssueTitle),
  ...IssueEdits,
}).pipe(
  Schema.filter((update) => Object.keys(update).length > 0, {
    message: () => "Change at least one field",
  })
);
export type LinearIssueUpdate = typeof LinearIssueUpdate.Type;

export const LinearIssueCreate = Schema.Struct({
  teamId: Schema.String,
  title: IssueTitle,
  ...IssueEdits,
});
export type LinearIssueCreate = typeof LinearIssueCreate.Type;

export const LinearAuthor = Schema.Struct({
  userId: Schema.NullOr(Schema.String),
  name: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
  via: Schema.NullOr(Schema.String),
});
export type LinearAuthor = typeof LinearAuthor.Type;

export const LinearComment = Schema.Struct({
  id: Schema.String,
  body: Schema.String,
  createdAt: Schema.Date,
  author: LinearAuthor,
});
export type LinearComment = typeof LinearComment.Type;

export const LinearCommentPage = Schema.Struct({
  comments: Schema.Array(LinearComment),
  nextCursor: Schema.NullOr(Schema.String),
});
export type LinearCommentPage = typeof LinearCommentPage.Type;

export const LinearCommentCreate = Schema.Struct({
  body: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(10_000)),
});
export type LinearCommentCreate = typeof LinearCommentCreate.Type;
