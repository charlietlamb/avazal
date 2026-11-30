import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { OptionalViewerTimeZone } from "../../time/time-zone";

export class NoMailbox extends Schema.TaggedError<NoMailbox>()(
  "NoMailbox",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export const ForwardRequest = Schema.Struct({
  timeZone: OptionalViewerTimeZone,
});
export type ForwardRequest = typeof ForwardRequest.Type;
