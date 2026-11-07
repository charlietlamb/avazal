import { dedupHash } from "@avazal/jobs/dedup-hash";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Schema } from "effect";

export const CalendarJob = Schema.Union(
  Schema.TaggedStruct("CalendarSync", {
    accountId: MailAccountId,
    calendarId: Schema.String,
  }),
  Schema.TaggedStruct("CalendarBackfill", { accountId: MailAccountId }),
  Schema.TaggedStruct("RenewCalendarWatch", {
    accountId: MailAccountId,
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
  dedupHash(`${encodeCalendarJob(job)}${Math.floor(nowMillis / MINUTE_MS)}`);
