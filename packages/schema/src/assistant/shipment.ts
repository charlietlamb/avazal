import { Schema } from "effect";

export const Shipment = Schema.Union(
  Schema.TaggedStruct("PullMerged", {
    repo: Schema.String,
    number: Schema.Int,
    url: Schema.String,
    mergedAt: Schema.Date,
  }),
  Schema.TaggedStruct("IssueClosed", {
    issueId: Schema.String,
    title: Schema.String,
  })
);
export type Shipment = typeof Shipment.Type;
