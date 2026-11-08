import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { CalendarTimeZoneLive } from "@avazal/scheduling/calendar-time-zone";
import { CalendarTimeZone } from "@avazal/scheduling/preferences";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { ApiHarness } from "../api-client";
import { connectWithCalendar } from "../worker/worker-harness";

const primaryZone = (userId: string) =>
  Effect.flatMap(CalendarTimeZone, (zones) => zones.primary(userId)).pipe(
    Effect.map((zone) => Option.getOrUndefined(zone) as string | undefined),
    Effect.provide(CalendarTimeZoneLive)
  );

it.live(ApiHarness, 60_000)("primary calendar time zone", (it) => {
  it.effect("reads the zone of the user's primary Google calendar", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      yield* fake.calendar.addCalendar({
        id: fake.emailAddress,
        summary: fake.emailAddress,
        timeZone: "Asia/Tokyo",
        primary: true,
      });
      yield* fake.calendar.addCalendar({
        id: "team",
        summary: "Team",
        timeZone: "Europe/Paris",
      });
      const { accountId } = yield* connectWithCalendar("cal-tz");
      const db = yield* Database;
      const [row] = yield* Effect.promise(() =>
        db
          .select({ userId: mailAccount.userId })
          .from(mailAccount)
          .where(eq(mailAccount.id, accountId))
      );

      expect(yield* primaryZone(row?.userId ?? "")).toBe("Asia/Tokyo");
      expect(yield* primaryZone("user_nobody")).toBeUndefined();
    })
  );
});
