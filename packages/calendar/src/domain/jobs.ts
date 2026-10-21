import { createHash } from "node:crypto";
import { Schema } from "effect";

export const CalendarJob = Schema.Union(
  Schema.TaggedStruct("CalendarSync", {
    accountId: Schema.String,
    calendarId: Schema.String,
  }),
  Schema.TaggedStruct("CalendarBackfill", { accountId: Schema.String }),
  Schema.TaggedStruct("RenewCalendarWatch", {
    accountId: Schema.String,
    calendarId: Schema.String,
  }),
  Schema.TaggedStruct("ExtendCalendarWindow", {}),
  Schema.TaggedStruct("ReleaseExpiredHolds", {})
);
export type CalendarJob = typeof CalendarJob.Type;

export const CALENDAR_SCHEDULE_GROUP = "calendar-schedules";

export const groupOf = (job: CalendarJob) =>
  "accountId" in job ? `${job.accountId}:calendar` : CALENDAR_SCHEDULE_GROUP;

export const encodeCalendarJob = Schema.encodeSync(
  Schema.parseJson(CalendarJob)
);
export const decodeCalendarJob = Schema.decodeUnknown(
  Schema.parseJson(CalendarJob)
);

const MINUTE_MS = 60_000;

export const deduplicationId = (job: CalendarJob, nowMillis: number) =>
  createHash("sha256")
    .update(`${encodeCalendarJob(job)}${Math.floor(nowMillis / MINUTE_MS)}`)
    .digest("hex");
