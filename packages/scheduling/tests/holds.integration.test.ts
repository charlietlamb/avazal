import { describe, expect } from "bun:test";
import {
  CalendarHarness,
  connectAccount,
} from "@avazal/calendar/calendar-harness";
import { CalendarProvider } from "@avazal/calendar/calendar-provider";
import { Database } from "@avazal/db/client";
import { calendarCalendar, mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { scopesFor } from "@avazal/schema/deliverability";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, TestClock } from "effect";
import {
  NoCalendarTimeZone,
  Preferences,
  PreferencesLive,
} from "../src/preferences";
import { Availability, AvailabilityLive } from "../src/services/availability";
import { Holds, HoldsLive } from "../src/services/holds";
import { seedHoldDraft } from "./hold-seed";

const NOW = Date.parse("2026-04-15T12:00:00Z");
const SLOTS = [14, 15, 16].map((hour) => ({
  start: new Date(`2026-04-16T${hour}:00:00Z`),
  end: new Date(`2026-04-16T${hour}:30:00Z`),
  label: `Thu 16 Apr ${hour - 12}pm GMT`,
}));

let crashesAfterInsert = 0;

const CrashAfterInsert = Layer.effect(
  CalendarProvider,
  Effect.map(CalendarProvider, (google) =>
    CalendarProvider.of({
      ...google,
      insertEvent: (accountId, calendarId, event) =>
        google.insertEvent(accountId, calendarId, event).pipe(
          Effect.tap(() => {
            if (crashesAfterInsert === 0) {
              return Effect.void;
            }
            crashesAfterInsert -= 1;
            return Effect.die("crashed after the Google insert");
          })
        ),
    })
  )
);

const HoldsHarness = Layer.merge(HoldsLive, AvailabilityLive).pipe(
  Layer.provide(CrashAfterInsert),
  Layer.provideMerge(PreferencesLive.pipe(Layer.provide(NoCalendarTimeZone))),
  Layer.provideMerge(CalendarHarness)
);

const test = (
  name: string,
  body: Effect.Effect<void, unknown, Layer.Layer.Success<typeof HoldsHarness>>
) => it.effect(name, () => body.pipe(Effect.provide(HoldsHarness)));

const seedDraft = (slug: string) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(NOW);
    const { accountId, organizationId, userId } = yield* connectAccount(slug);
    const calendarId = (yield* GmailFake).emailAddress;
    const db = yield* Database;
    const at = new Date(NOW);
    yield* Effect.promise(async () => {
      await db
        .update(mailAccount)
        .set({ scope: scopesFor(["calendar"]).join(" ") })
        .where(eq(mailAccount.id, accountId));
      await db.insert(calendarCalendar).values({
        id: `ccal_${slug}`,
        organizationId,
        accountId,
        googleId: calendarId,
        summary: "Primary",
        primary: true,
        timeZone: "UTC",
        updatedAt: at,
      });
    });
    const draftId = yield* seedHoldDraft({
      accountId,
      at,
      slots: SLOTS,
      slug,
      toAddress: calendarId,
    });
    return { accountId, calendarId, draftId, userId };
  });

const liveEvents = (accountId: string, calendarId: string) =>
  Effect.flatMap(CalendarProvider, (google) =>
    google.events(
      accountId,
      calendarId,
      {
        _tag: "Window",
        timeMin: new Date("2026-04-16T00:00:00Z"),
        timeMax: new Date("2026-04-17T00:00:00Z"),
      },
      Option.none()
    )
  ).pipe(
    Effect.map((page) =>
      page.items.filter((item) => item.status !== "cancelled")
    )
  );

const states = (userId: string, draftId: string) =>
  Effect.flatMap(Holds, (holds) => holds.forDraft(userId, draftId)).pipe(
    Effect.map((held) => held.map(({ state }) => state))
  );

describe("Holds over the Google fake", () => {
  test(
    "holding a draft's times places one free event per slot titled after the thread",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-free");
      const placed = yield* (yield* Holds).hold(userId, draftId, "3d");
      expect(placed.map(({ state }) => state)).toEqual([
        "Held",
        "Held",
        "Held",
      ]);
      expect(placed.map(({ label }) => label)).toEqual(
        SLOTS.map(({ label }) => label)
      );
      const events = yield* liveEvents(accountId, calendarId);
      expect(events).toHaveLength(3);
      for (const event of events) {
        expect(event.summary).toBe("Hold. Intro call");
        expect(event.transparency).toBe("transparent");
        expect(placed.map(({ id }) => id)).toContain(
          event.extendedProperties?.private?.avazalHoldId ?? ""
        );
      }
    })
  );

  test(
    "a busy preference places opaque holds",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-busy");
      const preferences = yield* Preferences;
      const current = yield* preferences.get(userId, Option.none());
      yield* preferences.update(userId, { ...current, holds: "busy" });
      yield* (yield* Holds).hold(userId, draftId, "3d");
      const events = yield* liveEvents(accountId, calendarId);
      expect(events.map(({ transparency }) => transparency)).toEqual([
        "opaque",
        "opaque",
        "opaque",
      ]);
    })
  );

  test(
    "busy holds block the next suggestion before the calendar syncs",
    Effect.gen(function* () {
      const { draftId, userId } = yield* seedDraft("hold-busy-suggest");
      const preferences = yield* Preferences;
      const current = yield* preferences.get(userId, Option.none());
      yield* preferences.update(userId, { ...current, holds: "busy" });
      yield* (yield* Holds).hold(userId, draftId, "3d");
      const { slots } = yield* (yield* Availability).suggest(userId, {
        window: {
          start: Date.parse("2026-04-16T14:00:00Z"),
          end: Date.parse("2026-04-16T17:00:00Z"),
        },
        durationMinutes: 30,
        excludedDays: [],
        attendees: [],
        allowFocus: false,
      });
      expect(
        slots.filter((slot) =>
          SLOTS.some(
            (held) =>
              slot.start < held.end.getTime() && held.start.getTime() < slot.end
          )
        )
      ).toEqual([]);
    })
  );

  test(
    "a crash between the Google insert and the local write retries into one event per slot",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-crash");
      const holds = yield* Holds;
      crashesAfterInsert = 1;
      const crashed = yield* Effect.exit(holds.hold(userId, draftId, "3d"));
      expect(crashed._tag).toBe("Failure");
      expect(crashesAfterInsert).toBe(0);
      yield* holds.hold(userId, draftId, "3d");
      expect(yield* liveEvents(accountId, calendarId)).toHaveLength(3);
      expect(yield* states(userId, draftId)).toEqual(["Held", "Held", "Held"]);
    })
  );

  test(
    "discarding a draft whose placement crashed deletes the stray events",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-crash-discard");
      const holds = yield* Holds;
      crashesAfterInsert = 3;
      yield* Effect.exit(holds.hold(userId, draftId, "3d"));
      expect(crashesAfterInsert).toBe(0);
      expect(yield* liveEvents(accountId, calendarId)).toHaveLength(3);
      yield* holds.releaseDraft(draftId);
      expect(yield* liveEvents(accountId, calendarId)).toEqual([]);
      expect(yield* states(userId, draftId)).toEqual([
        "Failed",
        "Failed",
        "Failed",
      ]);
    })
  );

  test(
    "holding twice at once still places three events",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-double");
      const holds = yield* Holds;
      yield* Effect.all(
        [holds.hold(userId, draftId, "3d"), holds.hold(userId, draftId, "3d")],
        { concurrency: 2 }
      );
      expect(yield* liveEvents(accountId, calendarId)).toHaveLength(3);
      expect(yield* states(userId, draftId)).toEqual(["Held", "Held", "Held"]);
    })
  );

  test(
    "holds past their expiry are deleted and marked Expired",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-expire");
      const holds = yield* Holds;
      yield* holds.hold(userId, draftId, "1d");
      expect(yield* holds.expire()).toBe(0);
      yield* TestClock.adjust("25 hours");
      expect(yield* holds.expire()).toBe(3);
      expect(yield* liveEvents(accountId, calendarId)).toEqual([]);
      expect(yield* states(userId, draftId)).toEqual([
        "Expired",
        "Expired",
        "Expired",
      ]);
    })
  );

  test(
    "releasing a draft's holds deletes their events",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-release");
      const holds = yield* Holds;
      yield* holds.hold(userId, draftId, "3d");
      yield* holds.releaseDraft(draftId);
      expect(yield* liveEvents(accountId, calendarId)).toEqual([]);
      expect(yield* states(userId, draftId)).toEqual([
        "Released",
        "Released",
        "Released",
      ]);
    })
  );

  test(
    "a hold deleted in Google becomes Released",
    Effect.gen(function* () {
      const { accountId, calendarId, draftId, userId } =
        yield* seedDraft("hold-external");
      const holds = yield* Holds;
      yield* holds.hold(userId, draftId, "3d");
      const [first] = yield* liveEvents(accountId, calendarId);
      yield* (yield* CalendarProvider).deleteEvent(accountId, calendarId, {
        id: first?.id ?? "",
        etag: first?.etag ?? "",
      });
      yield* holds.reconcile(accountId);
      const after = yield* holds.forDraft(userId, draftId);
      expect(after.map(({ state }) => state).sort()).toEqual([
        "Held",
        "Held",
        "Released",
      ]);
      expect(yield* liveEvents(accountId, calendarId)).toHaveLength(2);
    })
  );
});
