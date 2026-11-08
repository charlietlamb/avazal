import { describe, expect } from "bun:test";
import { CalendarProvider } from "@avazal/calendar/ports/calendar-provider";
import { CalendarHarness } from "@avazal/calendar/testing/calendar-harness";
import { Database } from "@avazal/db/client";
import { calendarHold } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, Layer, Option, TestClock } from "effect";
import {
  NoCalendarTimeZone,
  Preferences,
  PreferencesLive,
} from "../../src/preferences";
import {
  Availability,
  AvailabilityLive,
} from "../../src/services/availability";
import { Holds, HoldsLive } from "../../src/services/holds";
import { seedCalendarDraft } from "./hold-seed";

const NOW = Date.parse("2026-04-15T12:00:00Z");
const SLOTS = [14, 15, 16].map((hour) => ({
  start: new Date(`2026-04-16T${hour}:00:00Z`),
  end: new Date(`2026-04-16T${hour}:30:00Z`),
  label: `Thu 16 Apr ${hour - 12}pm GMT`,
}));

let crashesAfterInsert = 0;
let expiresDuringPatch = false;

const CrashAfterInsert = Layer.effect(
  CalendarProvider,
  Effect.gen(function* () {
    const google = yield* CalendarProvider;
    const db = yield* Database;
    const expireHold = (googleEventId: string) =>
      Effect.promise(() =>
        db
          .update(calendarHold)
          .set({ state: "Expired" })
          .where(eq(calendarHold.googleEventId, googleEventId))
      );
    return CalendarProvider.of({
      ...google,
      patchEvent: (accountId, calendarId, event, changes) =>
        google.patchEvent(accountId, calendarId, event, changes).pipe(
          Effect.tap(() => {
            if (!expiresDuringPatch) {
              return Effect.void;
            }
            expiresDuringPatch = false;
            return expireHold(event.id);
          })
        ),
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
    });
  })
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

const seedDraft = (slug: string) => seedCalendarDraft(slug, NOW, SLOTS);

const liveEvents = (accountId: MailAccountId, calendarId: string) =>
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
    "a hold's label is sealed at rest and reads back",
    Effect.gen(function* () {
      const label = "Thu 16 Apr walruscanary";
      const { draftId, userId } = yield* seedCalendarDraft("hold-rest", NOW, [
        {
          start: new Date("2026-04-16T14:00:00Z"),
          end: new Date("2026-04-16T14:30:00Z"),
          label,
        },
      ]);
      const placed = yield* (yield* Holds).hold(userId, draftId, "1d");
      const db = yield* Database;
      const stored = yield* Effect.promise(() =>
        db.execute<{ row: string }>(
          sql`SELECT t::text AS row FROM calendar_holds t`
        )
      );
      const hex = Buffer.from("walruscanary").toString("hex");
      expect({
        labels: placed.map((hold) => hold.label),
        leaks: stored.rows.filter(
          ({ row }) => row.includes("walruscanary") || row.includes(hex)
        ),
      }).toEqual({ labels: [label], leaks: [] });
    })
  );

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

  test(
    "confirm fails Changed when the hold expires while Google is patched",
    Effect.gen(function* () {
      const { draftId, userId } = yield* seedDraft("hold-expire-confirm");
      const holds = yield* Holds;
      yield* holds.hold(userId, draftId, "1d");
      expiresDuringPatch = true;
      const result = yield* Effect.flip(
        holds.confirm(userId, draftId, SLOTS[1] as (typeof SLOTS)[number], {
          summary: "Intro call",
          attendees: ["maya@fund.example"],
        })
      );
      expect(result).toMatchObject({
        _tag: "HoldsUnavailable",
        reason: "Changed",
      });
      expect(yield* states(userId, draftId)).toEqual([
        "Held",
        "Expired",
        "Held",
      ]);
    })
  );
});
