import { describe, expect, test } from "bun:test";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { Transient } from "@avazal/schema/providers/errors";
import { Duration, Effect, Layer, Option } from "effect";
import {
  CalendarProvider,
  type CalendarProviderShape,
} from "../src/ports/calendar-provider";
import {
  Calendars,
  type CalendarsShape,
  type StoredCalendar,
} from "../src/repositories/calendars";
import { CalendarConfig } from "../src/services/calendar-config";
import { makeCalendarHandover } from "../src/services/calendar-handover";
import { CalendarJobs } from "../src/services/calendar-jobs";

const ACCOUNT = toMailAccountId("macc_1");
const EXPIRES = new Date("2030-01-01T00:00:00Z");

const stub = <T>(partial: Partial<T>) => partial as T;

const calendar = (channelId: string | null): StoredCalendar => ({
  accountId: ACCOUNT,
  channelId,
  channelResourceId: channelId === null ? null : "old-resource",
  cursor: undefined,
  googleId: "primary",
  id: "cal_1",
  organizationId: "org_1",
  selected: true,
  timeZone: "UTC",
  watchExpiresAt: null,
});

const handoverOf = (options: {
  readonly stopFails?: boolean;
  readonly webhookUrl?: string;
}) => {
  const log: string[] = [];
  const provider = stub<CalendarProviderShape>({
    watch: (_accountId, _calendarId, request) =>
      Effect.sync(() => {
        log.push(`watch ${request.address}`);
        return { expiresAt: EXPIRES, id: request.id, resourceId: "new" };
      }),
    stop: (_accountId, channel) =>
      options.stopFails
        ? Effect.sync(() => log.push(`stop ${channel.id} failed`)).pipe(
            Effect.zipRight(Effect.fail(new Transient({ reason: "boom" })))
          )
        : Effect.sync(() => {
            log.push(`stop ${channel.id}`);
          }),
  });
  const calendars = stub<CalendarsShape>({
    setChannel: (_calendar, channel) =>
      Effect.sync(() => {
        log.push(`persist ${channel?.resourceId}`);
      }),
  });
  const layer = Layer.mergeAll(
    Layer.succeed(CalendarProvider, provider),
    Layer.succeed(Calendars, calendars),
    Layer.succeed(CalendarConfig, {
      apiUrl: "http://google.test",
      requestTimeout: Duration.seconds(30),
      webhookUrl: Option.fromNullable(
        options.webhookUrl ?? "https://api.work.avazal.com/webhooks/calendar"
      ),
    }),
    Layer.succeed(
      CalendarJobs,
      CalendarJobs.of({
        enqueue: (job) =>
          Effect.sync(() => {
            log.push(`enqueue ${job._tag}`);
          }),
      })
    )
  );
  const run = (stored: StoredCalendar) =>
    Effect.flatMap(makeCalendarHandover, (handover) => handover(stored)).pipe(
      Effect.provide(layer),
      Effect.runPromise
    );
  return { log, run };
};

describe("calendar handover", () => {
  test("the new channel is persisted before the old one is stopped, then a catch-up sync is queued", async () => {
    const { log, run } = handoverOf({});
    await run(calendar("old-channel"));
    expect(log).toEqual([
      "watch https://api.work.avazal.com/webhooks/calendar",
      "persist new",
      "stop old-channel",
      "enqueue CalendarSync",
    ]);
  });

  test("a failed stop of the old channel keeps the new channel and still catches up", async () => {
    const { log, run } = handoverOf({ stopFails: true });
    await run(calendar("old-channel"));
    expect(log).toEqual([
      "watch https://api.work.avazal.com/webhooks/calendar",
      "persist new",
      "stop old-channel failed",
      "enqueue CalendarSync",
    ]);
  });

  test("a first watch has nothing to stop and nothing to catch up", async () => {
    const { log, run } = handoverOf({});
    await run(calendar(null));
    expect(log).toEqual([
      "watch https://api.work.avazal.com/webhooks/calendar",
      "persist new",
    ]);
  });
});
