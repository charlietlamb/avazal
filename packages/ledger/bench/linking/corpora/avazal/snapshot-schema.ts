import { Schema } from "effect";

const Comment = Schema.Struct({
  author: Schema.NullOr(Schema.String),
  body: Schema.String,
  createdAt: Schema.String,
});

const Commit = Schema.Struct({
  authorLogin: Schema.NullOr(Schema.String),
  authorName: Schema.String,
  authoredDate: Schema.String,
  message: Schema.String,
  sha: Schema.String,
});

const CrossRef = Schema.Struct({
  createdAt: Schema.String,
  from: Schema.Number,
  kind: Schema.Literal("cross-reference", "connected"),
  to: Schema.Number,
});

const PullRequest = Schema.Struct({
  author: Schema.NullOr(Schema.String),
  authorType: Schema.String,
  baseRef: Schema.String,
  body: Schema.String,
  closedAt: Schema.NullOr(Schema.String),
  closing: Schema.Array(Schema.Number),
  comments: Schema.Array(Comment),
  commits: Schema.Array(Commit),
  createdAt: Schema.String,
  crossRefs: Schema.Array(CrossRef),
  files: Schema.Array(Schema.String),
  headRef: Schema.String,
  mergeCommit: Schema.NullOr(Schema.String),
  mergedAt: Schema.NullOr(Schema.String),
  number: Schema.Number,
  state: Schema.String,
  title: Schema.String,
});

const Issue = Schema.Struct({
  author: Schema.NullOr(Schema.String),
  body: Schema.String,
  closedAt: Schema.NullOr(Schema.String),
  comments: Schema.Array(Comment),
  createdAt: Schema.String,
  number: Schema.Number,
  state: Schema.String,
  title: Schema.String,
});

export const Snapshot = Schema.Struct({
  fetchedAt: Schema.String,
  issues: Schema.Array(Issue),
  pullRequests: Schema.Array(PullRequest),
  redactions: Schema.Number,
  repo: Schema.String,
});
export type Snapshot = typeof Snapshot.Type;
export type SnapshotPullRequest = typeof PullRequest.Type;
export type SnapshotIssue = typeof Issue.Type;
export type SnapshotCommit = typeof Commit.Type;
export type SnapshotCrossRef = typeof CrossRef.Type;
