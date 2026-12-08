import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AskInput } from "../../public/run-ask";
import { ToolInput } from "./events";
import { AgentRunId, AskId } from "./ids";
import { MAX_PROMPT } from "./run";

export const AskStatus = Schema.Literal(
  "pending",
  "approved",
  "edited",
  "dismissed",
  "replied",
  "withdrawn",
  "expired"
);
export type AskStatus = typeof AskStatus.Type;

export const AskAnswer = Schema.Union(
  Schema.Struct({ decision: Schema.Literal("approved", "dismissed") }),
  Schema.Struct({ decision: Schema.Literal("edited"), input: ToolInput }),
  Schema.Struct({
    decision: Schema.Literal("replied"),
    text: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(MAX_PROMPT)),
  })
);
export type AskAnswer = typeof AskAnswer.Type;

export const ApprovalStatus = Schema.Struct({
  askId: AskId,
  status: AskStatus,
  answer: Schema.optional(AskAnswer),
});
export type ApprovalStatus = typeof ApprovalStatus.Type;

export const AskView = Schema.Struct({
  ...AskInput.fields,
  id: AskId,
  runId: AgentRunId,
  expiresAt: Schema.Date,
  createdAt: Schema.Date,
});
export type AskView = typeof AskView.Type;

export class AskNotFound extends Schema.TaggedError<AskNotFound>()(
  "AskNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class AskExpired extends Schema.TaggedError<AskExpired>()(
  "AskExpired",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 410 })
) {}

export class NotApprover extends Schema.TaggedError<NotApprover>()(
  "NotApprover",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class NotUndoable extends Schema.TaggedError<NotUndoable>()(
  "NotUndoable",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
