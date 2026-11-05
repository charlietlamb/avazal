import { describe, expect, test } from "bun:test";
import { toMailAccountId } from "@avazal/schema/mail-events";
import { Effect } from "effect";
import {
  CALENDAR_SCHEDULE_GROUP,
  type CalendarJob,
  decodeCalendarJob,
  deduplicationId,
  encodeCalendarJob,
  groupOf,
} from "../src/domain/jobs";

const ACCOUNT = toMailAccountId("macc_1");

const sync: CalendarJob = {
  _tag: "CalendarSync",
  accountId: ACCOUNT,
  calendarId: "primary",
};

describe("CalendarJob", () => {
  test("account jobs share one calendar group per account, schedules share one", () => {
    expect([
      groupOf(sync),
      groupOf({ _tag: "CalendarBackfill", accountId: ACCOUNT }),
      groupOf({
        _tag: "RenewCalendarWatch",
        accountId: ACCOUNT,
        calendarId: "primary",
      }),
      groupOf({ _tag: "ExtendCalendarWindow" }),
      groupOf({ _tag: "ReleaseExpiredHolds" }),
    ]).toEqual([
      "macc_1:calendar",
      "macc_1:calendar",
      "macc_1:calendar",
      CALENDAR_SCHEDULE_GROUP,
      CALENDAR_SCHEDULE_GROUP,
    ]);
  });

  test("the deduplication id for a fixed job and minute is unchanged", () => {
    expect(deduplicationId(sync, 60_000)).toBe(
      "37b2fbc429de05e8dde199c6cbc118cce842ac5bf5b7caeb393dbb8f21483cf4"
    );
  });

  test("the same job collapses within a minute and not across minutes", () => {
    expect(deduplicationId(sync, 60_000)).toBe(deduplicationId(sync, 119_999));
    expect(deduplicationId(sync, 60_000)).not.toBe(
      deduplicationId(sync, 120_000)
    );
    expect(deduplicationId(sync, 60_000)).not.toBe(
      deduplicationId({ ...sync, calendarId: "work" }, 60_000)
    );
  });

  test("a job round-trips and a mail job body is rejected", async () => {
    expect(
      await Effect.runPromise(decodeCalendarJob(encodeCalendarJob(sync)))
    ).toEqual(sync);
    const mail = await Effect.runPromise(
      Effect.either(decodeCalendarJob('{"_tag":"Sync","accountId":"macc_1"}'))
    );
    expect(mail._tag).toBe("Left");
  });
});
