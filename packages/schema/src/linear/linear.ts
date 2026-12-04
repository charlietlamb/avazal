import { IsoDay } from "@avazal/contracts/time/iso-day";
import { Schema } from "effect";
import { describedId } from "../ids/prefixed-id";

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
  id: Schema.String.annotations({
    description:
      "A Linear workflow state, the stateId linear_create and linear_update take. From linear_teams.",
  }),
  name: Schema.String,
  type: LinearStateType,
  color: Schema.String,
});
export type LinearState = typeof LinearState.Type;

export const LinearPriority = Schema.Literal(0, 1, 2, 3, 4);
export type LinearPriority = typeof LinearPriority.Type;

export const LinearLabel = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "A Linear label, one of the labelIds linear_create and linear_update take. From linear_teams.",
  }),
  name: Schema.String,
  color: Schema.String,
});
export type LinearLabel = typeof LinearLabel.Type;

export const LinearUser = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "A Linear user, the assigneeId linear_create and linear_update take. From linear_teams.",
  }),
  name: Schema.String,
  email: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
});
export type LinearUser = typeof LinearUser.Type;

const TeamFields = {
  id: Schema.String.annotations({
    description:
      "A Linear team, the teamId linear_create and linear_views take. From linear_teams.",
  }),
  key: Schema.String,
  name: Schema.String,
};

export const LinearIssue = Schema.Struct({
  id: describedId(
    Schema.UUID,
    "Linear's id for the issue. linear_ operations take it or the identifier as key. From linear_issues."
  ),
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
  id: Schema.String.annotations({
    description:
      "A saved Linear view, the view linear_issues takes. From linear_views.",
  }),
  name: Schema.String,
  teamId: Schema.NullOr(Schema.String).annotations({
    description: "The team the view belongs to, or null for a workspace view.",
  }),
});
export type LinearView = typeof LinearView.Type;

export const LinearIssuePage = Schema.Struct({
  issues: Schema.Array(LinearIssue),
  nextCursor: Schema.NullOr(Schema.String),
});
export type LinearIssuePage = typeof LinearIssuePage.Type;

export const LinearWorkspace = Schema.Struct({
  id: Schema.String.annotations({
    description: "The connected Linear workspace. From linear_status.",
  }),
  name: Schema.String,
  urlKey: Schema.String,
});
export type LinearWorkspace = typeof LinearWorkspace.Type;

const IssueTitle = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(255));

const IssueEdits = {
  description: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.maxLength(100_000)))
  ),
  stateId: Schema.optional(
    Schema.String.annotations({ description: "A state id from linear_teams." })
  ),
  assigneeId: Schema.optional(
    Schema.NullOr(Schema.String).annotations({
      description: "A user id from linear_teams, or null to unassign.",
    })
  ),
  priority: Schema.optional(LinearPriority),
  dueDate: Schema.optional(Schema.NullOr(IsoDay)),
  labelIds: Schema.optional(
    Schema.Array(Schema.String).annotations({
      description: "Label ids from linear_teams. Replaces the labels.",
    })
  ),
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
  teamId: Schema.String.annotations({
    description: "A team id from linear_teams.",
  }),
  title: IssueTitle,
  ...IssueEdits,
});
export type LinearIssueCreate = typeof LinearIssueCreate.Type;

export const LinearAuthor = Schema.Struct({
  userId: Schema.NullOr(Schema.String).annotations({
    description: "The Linear user who wrote it, or null for an integration.",
  }),
  name: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
  via: Schema.NullOr(Schema.String),
});
export type LinearAuthor = typeof LinearAuthor.Type;

export const LinearComment = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "A comment on the issue. From linear_comments or linear_comment.",
  }),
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
