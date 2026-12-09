import { Schema } from "effect";

const Maybe = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optional(Schema.NullOr(schema));

const Account = Schema.Struct({
  login: Schema.String,
  type: Schema.optional(Schema.String),
  avatar_url: Schema.optional(Schema.String),
});

const Label = Schema.Struct({ name: Schema.String });

const Envelope = Schema.Struct({
  repository: Schema.Struct({
    id: Schema.optional(Schema.Number),
    full_name: Schema.String,
    default_branch: Schema.optional(Schema.String),
  }),
  sender: Account,
});

const Pull = Schema.Struct({
  number: Schema.Int,
  title: Schema.String,
  html_url: Schema.String,
  state: Schema.String,
  body: Maybe(Schema.String),
  draft: Schema.optional(Schema.Boolean),
  merged: Schema.optional(Schema.Boolean),
  created_at: Maybe(Schema.String),
  updated_at: Maybe(Schema.String),
  closed_at: Maybe(Schema.String),
  merged_at: Maybe(Schema.String),
  merge_commit_sha: Maybe(Schema.String),
  user: Maybe(Account),
  labels: Schema.optional(Schema.Array(Label)),
  requested_reviewers: Schema.optional(Schema.Array(Account)),
  head: Schema.Struct({ ref: Schema.String, sha: Schema.String }),
  base: Schema.Struct({ ref: Schema.String }),
  commits: Schema.optional(Schema.Int),
  changed_files: Schema.optional(Schema.Int),
  additions: Schema.optional(Schema.Int),
  deletions: Schema.optional(Schema.Int),
});

export const PullRequestPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    pull_request: Pull,
    installation: Schema.optional(Schema.Struct({ id: Schema.Int })),
    requested_reviewer: Schema.optional(Account),
    requested_team: Schema.optional(Schema.Struct({ slug: Schema.String })),
  })
);

export const ReviewPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    pull_request: Pull,
    review: Schema.Struct({
      id: Schema.Int,
      state: Schema.String,
      user: Maybe(Account),
      body: Maybe(Schema.String),
      html_url: Schema.optional(Schema.String),
      submitted_at: Maybe(Schema.String),
      commit_id: Schema.optional(Schema.String),
    }),
  })
);

const Issue = Schema.Struct({
  number: Schema.Int,
  title: Schema.String,
  html_url: Schema.String,
  state: Schema.String,
  state_reason: Maybe(Schema.String),
  body: Maybe(Schema.String),
  created_at: Maybe(Schema.String),
  updated_at: Maybe(Schema.String),
  closed_at: Maybe(Schema.String),
  user: Maybe(Account),
  labels: Schema.optional(Schema.Array(Label)),
  pull_request: Schema.optional(Schema.Unknown),
});

export const IssuePayload = Schema.extend(
  Envelope,
  Schema.Struct({ action: Schema.String, issue: Issue })
);

export const CommentPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    issue: Issue,
    comment: Schema.Struct({
      id: Schema.Int,
      body: Maybe(Schema.String),
      html_url: Schema.optional(Schema.String),
      created_at: Maybe(Schema.String),
    }),
  })
);

const Commit = Schema.Struct({
  id: Schema.String,
  message: Schema.String,
  url: Schema.optional(Schema.String),
  timestamp: Maybe(Schema.String),
  author: Schema.Struct({
    name: Schema.String,
    username: Schema.optional(Schema.String),
  }),
  added: Schema.optional(Schema.Array(Schema.String)),
  modified: Schema.optional(Schema.Array(Schema.String)),
  removed: Schema.optional(Schema.Array(Schema.String)),
});

export const PushPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    ref: Schema.String,
    after: Schema.optional(Schema.String),
    deleted: Schema.optional(Schema.Boolean),
    commits: Schema.Array(Commit),
  })
);

const PullNumber = Schema.Struct({ number: Schema.Int });

const CheckApp = Schema.Struct({
  slug: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
});

export const CheckSuitePayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    check_suite: Schema.Struct({
      id: Schema.Int,
      head_sha: Schema.String,
      head_branch: Maybe(Schema.String),
      status: Maybe(Schema.String),
      conclusion: Maybe(Schema.String),
      updated_at: Maybe(Schema.String),
      pull_requests: Schema.optional(Schema.Array(PullNumber)),
      app: Maybe(CheckApp),
    }),
  })
);

export const CheckRunPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    action: Schema.String,
    check_run: Schema.Struct({
      id: Schema.Int,
      name: Schema.String,
      head_sha: Schema.String,
      status: Maybe(Schema.String),
      conclusion: Maybe(Schema.String),
      started_at: Maybe(Schema.String),
      completed_at: Maybe(Schema.String),
      html_url: Maybe(Schema.String),
      app: Maybe(CheckApp),
      check_suite: Maybe(Schema.Struct({ head_branch: Maybe(Schema.String) })),
      pull_requests: Schema.optional(Schema.Array(PullNumber)),
    }),
  })
);

const Deployment = Schema.Struct({
  id: Schema.Int,
  sha: Schema.String,
  ref: Schema.String,
  environment: Schema.String,
  production_environment: Schema.optional(Schema.Boolean),
  transient_environment: Schema.optional(Schema.Boolean),
  description: Maybe(Schema.String),
  created_at: Maybe(Schema.String),
});

export const DeploymentPayload = Schema.extend(
  Envelope,
  Schema.Struct({ deployment: Deployment })
);

export const DeploymentStatusPayload = Schema.extend(
  Envelope,
  Schema.Struct({
    deployment: Deployment,
    deployment_status: Schema.Struct({
      state: Schema.String,
      environment: Schema.optional(Schema.String),
      description: Maybe(Schema.String),
      target_url: Maybe(Schema.String),
      created_at: Maybe(Schema.String),
    }),
  })
);

export type Account = typeof Account.Type;
