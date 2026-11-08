import { describe, expect } from "bun:test";
import {
  type CalendarProviderShape,
  EventChanged,
} from "@avazal/calendar/ports/calendar-provider";
import type { HoldStateTag } from "@avazal/schema/calendar/holds";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import type { HoldRow } from "../../src/repositories/holds";
import {
  makeHoldRelease,
  releaseAccountHolds,
} from "../../src/services/hold-release";

const ACCOUNT = toMailAccountId("macc_holds");
const AT = new Date("2026-10-26T09:00:00Z");

const holdIn = (state: HoldStateTag, etag: string | null = null): HoldRow => ({
  id: `hold_${state}`,
  organizationId: "org_holds",
  userId: "user_holds",
  accountId: ACCOUNT,
  draftId: "mdrf_holds",
  googleCalendarId: "primary",
  slotStart: AT,
  slotEnd: AT,
  label: "Tue 9:00",
  googleEventId: `av${state.toLowerCase()}`,
  etag,
  state,
  expiresAt: AT,
  createdAt: AT,
  updatedAt: AT,
});

const ALL_STATES = [
  holdIn("Requested"),
  holdIn("Held", "etag-held"),
  holdIn("Confirmed", "etag-confirmed"),
  holdIn("Released", "etag-released"),
  holdIn("Expired", "etag-expired"),
  holdIn("Failed"),
];

interface Released {
  readonly deleted: string[];
  readonly settled: string[];
}

const releaseAll = (
  rows: readonly HoldRow[],
  changed: ReadonlySet<string> = new Set()
) =>
  Effect.gen(function* () {
    const seen: Released = { deleted: [], settled: [] };
    const calendar: Pick<CalendarProviderShape, "deleteEvent"> = {
      deleteEvent: (_, __, event) =>
        Effect.suspend(() => {
          seen.deleted.push(`${event.id}@${event.etag ?? "none"}`);
          return changed.has(event.id)
            ? Effect.fail(new EventChanged({ eventId: event.id }))
            : Effect.void;
        }),
    };
    const { release } = makeHoldRelease(calendar, (row, changes) =>
      Effect.sync(() => {
        seen.settled.push(`${row.state}->${changes.state}`);
        return true;
      })
    );
    yield* releaseAccountHolds(() => Effect.succeed(rows), release)(ACCOUNT);
    return seen;
  });

describe("releasing an account's holds", () => {
  it.effect("removes only unconfirmed holds, guarded by their etag", () =>
    Effect.gen(function* () {
      const seen = yield* releaseAll(ALL_STATES);
      expect(seen.deleted.sort()).toEqual([
        "avheld@etag-held",
        "avrequested@none",
      ]);
      expect(seen.settled.sort()).toEqual([
        "Held->Released",
        "Requested->Failed",
      ]);
    })
  );

  it.effect("leaves a hold the owner changed in Google in place", () =>
    Effect.gen(function* () {
      const seen = yield* releaseAll(
        [holdIn("Held", "etag-held")],
        new Set(["avheld"])
      );
      expect(seen.deleted).toEqual(["avheld@etag-held"]);
      expect(seen.settled).toEqual(["Held->Released"]);
    })
  );
});

describe("settling a hold", () => {
  it.effect("reports a write that lost to a concurrent state change", () =>
    Effect.gen(function* () {
      const calendar: Pick<CalendarProviderShape, "deleteEvent"> = {
        deleteEvent: () => Effect.void,
      };
      const applied = (wins: boolean) =>
        makeHoldRelease(calendar, () => Effect.succeed(wins)).settle(
          holdIn("Held", "etag-held"),
          "Confirmed"
        );
      expect({
        won: yield* applied(true),
        lost: yield* applied(false),
      }).toEqual({ won: true, lost: false });
    })
  );
});
