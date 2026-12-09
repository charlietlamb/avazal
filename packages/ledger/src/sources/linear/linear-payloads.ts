import { Schema } from "effect";

const Maybe = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optional(Schema.NullOr(schema));

const Named = Schema.Struct({ id: Schema.String, name: Schema.String });

export const Actor = Schema.Struct({
  id: Schema.String,
  type: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  avatarUrl: Maybe(Schema.String),
});

export const Envelope = Schema.Struct({
  action: Schema.String,
  type: Schema.String,
  actor: Maybe(Actor),
  createdAt: Schema.optional(Schema.String),
  url: Maybe(Schema.String),
  updatedFrom: Maybe(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
});

export const Issue = Schema.Struct({
  id: Schema.String,
  identifier: Schema.String,
  title: Schema.String,
  description: Maybe(Schema.String),
  priorityLabel: Maybe(Schema.String),
  priority: Maybe(Schema.Int),
  assigneeId: Maybe(Schema.String),
  createdAt: Schema.String,
  updatedAt: Schema.String,
  state: Maybe(Schema.Struct({ name: Schema.String, type: Schema.String })),
  assignee: Maybe(Named),
  team: Maybe(Schema.Struct({ key: Schema.String })),
  project: Maybe(Named),
  cycle: Maybe(Schema.Struct({ number: Schema.Number })),
  labels: Maybe(Schema.Array(Schema.Struct({ name: Schema.String }))),
});
export type Issue = typeof Issue.Type;

export const Comment = Schema.Struct({
  id: Schema.String,
  body: Maybe(Schema.String),
  createdAt: Schema.String,
  issue: Maybe(
    Schema.Struct({
      id: Schema.String,
      identifier: Schema.String,
      title: Schema.optional(Schema.String),
      url: Schema.optional(Schema.String),
    })
  ),
});

export const Project = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  slugId: Maybe(Schema.String),
  createdAt: Schema.String,
  updatedAt: Schema.String,
  state: Maybe(Schema.String),
  status: Maybe(Schema.Struct({ name: Schema.String, type: Schema.String })),
});

export const Cycle = Schema.Struct({
  id: Schema.String,
  number: Schema.Number,
  name: Maybe(Schema.String),
  createdAt: Schema.String,
  startsAt: Maybe(Schema.String),
  endsAt: Maybe(Schema.String),
  completedAt: Maybe(Schema.String),
  team: Maybe(Schema.Struct({ key: Schema.String })),
});

export const withData = <A, I>(data: Schema.Schema<A, I>) =>
  Schema.extend(Envelope, Schema.Struct({ data }));
