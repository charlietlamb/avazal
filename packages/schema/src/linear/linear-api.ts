import { Schema } from "effect";
import { LinearWorkspace } from "./linear";

export const LinearConnectionStatus = Schema.Struct({
  configured: Schema.Boolean,
  workspace: Schema.NullOr(LinearWorkspace.pick("name", "urlKey")),
});
export type LinearConnectionStatus = typeof LinearConnectionStatus.Type;

export const LinearCallbackParams = Schema.Struct({
  state: Schema.UUID,
  code: Schema.optional(
    Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(512))
  ),
});

const Id = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(64));

/* Neither team nor view lists the viewer's own issues. */
export const LinearIssuesQuery = Schema.Struct({
  team: Schema.optional(Id),
  view: Schema.optional(Id),
  cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(256))),
});
export type LinearIssuesQuery = typeof LinearIssuesQuery.Type;
