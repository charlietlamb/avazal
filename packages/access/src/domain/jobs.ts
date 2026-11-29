import { Schema } from "effect";

export const AccessJob = Schema.TaggedStruct("PruneAccessEvents", {});
export type AccessJob = typeof AccessJob.Type;

export const ACCESS_SCHEDULE_GROUP = "access:schedules";

export const encodeAccessJob = Schema.encodeSync(Schema.parseJson(AccessJob));
