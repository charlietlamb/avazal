import { Schema } from "effect";

const GithubId = Schema.Positive.pipe(Schema.int());

const Envelope = Schema.Struct({
  installation: Schema.Struct({ id: GithubId }),
  repository: Schema.Struct({ id: GithubId, full_name: Schema.String }),
  sender: Schema.Struct({ login: Schema.String, type: Schema.String }),
});

const Subject = Schema.Struct({
  number: GithubId,
  title: Schema.String,
  html_url: Schema.String,
});

const PullRequest = Schema.extend(
  Subject,
  Schema.Struct({
    merged: Schema.optional(Schema.Boolean),
    draft: Schema.optional(Schema.Boolean),
    head: Schema.Struct({
      repo: Schema.NullOr(Schema.Struct({ id: GithubId })),
    }),
    base: Schema.Struct({
      ref: Schema.String,
      repo: Schema.Struct({ id: GithubId }),
    }),
  })
);

export const PullRequestPayload = Schema.extend(
  Envelope,
  Schema.Struct({ action: Schema.String, pull_request: PullRequest })
);

export const ReviewPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    review: Schema.Struct({ state: Schema.String }),
    pull_request: PullRequest,
  })
);

export const IssuePayload = Schema.extend(
  Envelope,
  Schema.Struct({ action: Schema.String, issue: Subject })
);

export const CommentPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    issue: Schema.extend(
      Subject,
      Schema.Struct({ pull_request: Schema.optional(Schema.Unknown) })
    ),
  })
);

export type Enveloped = typeof Envelope.Type;
