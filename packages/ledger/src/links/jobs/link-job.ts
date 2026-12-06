import { Schema } from "effect";
import { OrganizationId } from "../../schema/ids";

export const LinkJob = Schema.Struct({
  orgId: OrganizationId,
  root: Schema.String,
  linkerVersion: Schema.String,
});
export type LinkJob = typeof LinkJob.Type;

export const Settled = Schema.Union(
  Schema.TaggedStruct("done", { doneSeq: Schema.Number }),
  Schema.TaggedStruct("skipped", {
    reason: Schema.Literal("no_judge", "safeguard"),
  })
);
export type Settled = typeof Settled.Type;
