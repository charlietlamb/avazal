import { WebUrl } from "@avazal/harnesses/schema/harness-event";
import { Schema } from "effect";
import { AskAction } from "../agents/runs/events";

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
