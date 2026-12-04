import { Schema } from "effect";

const Login = Schema.NullOr(Schema.Struct({ login: Schema.String }));
const nodes = <A, I>(item: Schema.Schema<A, I>) =>
  Schema.Struct({ nodes: Schema.Array(item) });
const Related = Schema.optional(
  Schema.Struct({ number: Schema.optional(Schema.Number) })
);

const RawComment = Schema.Struct({
  author: Login,
  body: Schema.String,
  createdAt: Schema.String,
});

const RawCommit = Schema.Struct({
  commit: Schema.Struct({
    author: Schema.Struct({ name: Schema.String, user: Login }),
    authoredDate: Schema.String,
    message: Schema.String,
    oid: Schema.String,
  }),
});

const RawTimelineItem = Schema.Struct({
  __typename: Schema.String,
  createdAt: Schema.String,
  source: Related,
  subject: Related,
});

export const RawPullRequest = Schema.Struct({
  author: Schema.NullOr(
    Schema.Struct({ login: Schema.String, __typename: Schema.String })
  ),
  baseRefName: Schema.String,
  body: Schema.String,
  closedAt: Schema.NullOr(Schema.String),
  closingIssuesReferences: nodes(Schema.Struct({ number: Schema.Number })),
  comments: nodes(RawComment),
  commits: nodes(RawCommit),
  createdAt: Schema.String,
  files: nodes(Schema.Struct({ path: Schema.String })),
  headRefName: Schema.String,
  mergeCommit: Schema.NullOr(Schema.Struct({ oid: Schema.String })),
  mergedAt: Schema.NullOr(Schema.String),
  number: Schema.Number,
  state: Schema.String,
  timelineItems: nodes(RawTimelineItem),
  title: Schema.String,
});

export const RawIssue = Schema.Struct({
  author: Login,
  body: Schema.String,
  closedAt: Schema.NullOr(Schema.String),
  comments: nodes(RawComment),
  createdAt: Schema.String,
  number: Schema.Number,
  state: Schema.String,
  title: Schema.String,
});

export const PullRequestPage = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Struct({ pullRequests: nodes(RawPullRequest) }),
  }),
});
export const IssuePage = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.Struct({ issues: nodes(RawIssue) }),
  }),
});
export type RawPullRequest = typeof RawPullRequest.Type;
export type RawIssue = typeof RawIssue.Type;
export type RawComment = typeof RawComment.Type;
