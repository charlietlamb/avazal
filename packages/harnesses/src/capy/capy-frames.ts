import { Schema } from "effect";

export const StatusFrame = Schema.Struct({ status: Schema.String });

export const TranscriptFrame = Schema.Struct({
  id: Schema.String,
  source: Schema.String,
  tool: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  callId: Schema.optional(Schema.String),
  calls: Schema.optional(
    Schema.Array(
      Schema.Struct({
        tool: Schema.String,
        durationMs: Schema.Union(Schema.Number, Schema.String),
      })
    )
  ),
  authorName: Schema.optional(Schema.NullOr(Schema.String)),
});
export type TranscriptFrame = typeof TranscriptFrame.Type;

export const AssistantFrame = Schema.Struct({
  callId: Schema.String,
  text: Schema.String,
});

export const ToolCallFrame = Schema.Struct({
  callId: Schema.String,
  name: Schema.String,
  text: Schema.String,
});

export const ErrorFrame = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
});

export const CapyThread = Schema.Struct({
  id: Schema.String,
  projectId: Schema.NullOr(Schema.String),
  authorId: Schema.NullOr(Schema.String),
  status: Schema.String,
  visibility: Schema.optional(Schema.String),
  lastModelId: Schema.optional(Schema.NullOr(Schema.String)),
  usage: Schema.optional(
    Schema.Struct({
      totalCredits: Schema.Union(Schema.Number, Schema.String),
    })
  ),
  ask: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        key: Schema.String,
        kind: Schema.String,
        text: Schema.NullOr(Schema.String),
      })
    )
  ),
});
export type CapyThread = typeof CapyThread.Type;

export const CapyThreadPage = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      authorId: Schema.NullOr(Schema.String),
      title: Schema.NullOr(Schema.String),
      archived: Schema.Boolean,
      updatedAt: Schema.Date,
    })
  ),
});

export const CapyProjects = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({ id: Schema.String, name: Schema.String })
  ),
});

export const CapyUsers = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      email: Schema.String,
      firstName: Schema.NullishOr(Schema.String),
      lastName: Schema.NullishOr(Schema.String),
    })
  ),
});

export const CapyMessages = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({ id: Schema.String, source: Schema.String })
  ),
});

export const CapyUploads = Schema.Struct({
  targets: Schema.Array(
    Schema.Struct({ fileId: Schema.String, url: Schema.String })
  ),
});

export const CapyCaptains = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      projectId: Schema.NullOr(Schema.String),
      name: Schema.String,
      avatar: Schema.Struct({
        kind: Schema.String,
        value: Schema.String,
        background: Schema.String,
        image: Schema.optional(Schema.String),
      }),
      status: Schema.String,
      archived: Schema.Boolean,
      crewCount: Schema.optionalWith(Schema.Int, { default: () => 0 }),
    })
  ),
  cursor: Schema.NullOr(Schema.String),
});
