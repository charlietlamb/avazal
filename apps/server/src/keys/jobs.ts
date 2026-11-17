import { Schema } from "effect";

export const KeyJob = Schema.Union(
  Schema.TaggedStruct("PurgeDestroyedScopes", {}),
  Schema.TaggedStruct("PurgeScope", { scope: Schema.String }),
  Schema.TaggedStruct("RotateScopeKey", {
    scope: Schema.String,
    keyId: Schema.String,
  }),
  Schema.TaggedStruct("SweepKeys", {})
);
export type KeyJob = typeof KeyJob.Type;

const KEY_SCHEDULE_GROUP = "keys:schedules";

export const keyGroupOf = (job: KeyJob) =>
  "scope" in job ? `keys:${job.scope}` : KEY_SCHEDULE_GROUP;

export const encodeKeyJob = Schema.encodeSync(Schema.parseJson(KeyJob));
