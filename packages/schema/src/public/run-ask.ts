import { WebUrl } from "@avazal/harnesses/schema/harness-event";
import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AskAction } from "../agents/runs/events";

import { UserId } from "../principal";

export const AskInput = Schema.Struct({
  question: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200)),
  detail: Schema.optional(Schema.String.pipe(Schema.maxLength(2000))),
  link: Schema.optional(WebUrl),
  options: Schema.optional(
    Schema.Array(Schema.NonEmptyTrimmedString).pipe(Schema.maxItems(4))
  ),
  action: Schema.optional(AskAction).annotations({
    description:
      "The outward tool call you want approved. Once approved, call that tool with this input, or with the edited input from the answer.",
  }),
});
export type AskInput = typeof AskInput.Type;

export const ApprovalInput = Schema.extend(AskInput.omit("action", "options"), Schema.Struct({
  action: AskAction,
  approval: Schema.Struct({
    requestId: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(128)),
    approver: UserId,
    blocker: Schema.Boolean,
  }),
}));
export type ApprovalInput = typeof ApprovalInput.Type;

export const RunAskInput = Schema.Union(
  ApprovalInput,
  Schema.extend(AskInput, Schema.Struct({ approval: Schema.optional(Schema.Never) }))
);

export class ApprovalConflict extends Schema.TaggedError<ApprovalConflict>()(
  "ApprovalConflict",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
