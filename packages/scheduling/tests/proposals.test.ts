import { describe, expect, it } from "bun:test";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import type {
  MeetingRequest,
  ProposedSlots,
} from "@avazal/schema/calendar/meeting";
import {
  type Interval,
  type SlotRequest,
  TimeZone,
} from "@avazal/schema/calendar/scheduling";
import { Effect, Option } from "effect";
import { Availability } from "../src/services/availability";
import { makeProposals, type ProposalsShape } from "../src/services/proposals";

const LONDON = TimeZone.make("Europe/London");
const NEW_YORK = TimeZone.make("America/New_York");
const MINUTE = 60_000;

const open = (iso: string): Interval => ({
  start: Date.parse(iso),
  end: Date.parse(iso) + 30 * MINUTE,
});

const request: MeetingRequest = {
  durationMinutes: 30,
  window: {
    from: CalendarDate.make("2026-10-26"),
    to: CalendarDate.make("2026-10-30"),
  },
  excludedDays: ["tuesday"],
  attendees: ["maya@fund.example"],
  theirTimeZone: NEW_YORK,
  confidence: 0.9,
};

const harness = (free: readonly Interval[], calendar = true) => {
  const requests: SlotRequest[] = [];
  const proposals = makeProposals({
    availability: Availability.of({
      suggest: (_userId, slotRequest) =>
        Effect.sync(() => {
          requests.push(slotRequest);
          return {
            slots: free.filter(
              (slot) =>
                slot.start >= slotRequest.window.start &&
                slot.end <= slotRequest.window.end
            ),
            rejected: [],
            unknownAttendees: [],
          };
        }),
    }),
    hasCalendar: () => Effect.succeed(calendar),
  });
  const run = <A>(use: (proposals: ProposalsShape) => Effect.Effect<A>) =>
    Effect.runPromise(use(proposals));
  return { requests, run };
};

describe("Proposals", () => {
  it("asks Availability for the request's days in the owner's zone and labels both zones", async () => {
    const { requests, run } = harness([open("2026-10-28T15:00:00Z")]);
    const proposed = await run((proposals) =>
      proposals.propose(
        { userId: "user", organizationId: "org" },
        request,
        LONDON
      )
    );
    expect(requests).toEqual([
      {
        window: {
          start: Date.parse("2026-10-26T00:00:00Z"),
          end: Date.parse("2026-10-31T00:00:00Z"),
        },
        durationMinutes: 30,
        excludedDays: ["tuesday"],
        attendees: ["maya@fund.example"],
        theirTimeZone: NEW_YORK,
        allowFocus: false,
      },
    ]);
    expect(Option.map(proposed, ({ slots }) => slots)).toEqual(
      Option.some([
        {
          start: new Date("2026-10-28T15:00:00Z"),
          end: new Date("2026-10-28T15:30:00Z"),
          label: "Wed 28 Oct 3pm GMT / 11am EDT",
        },
      ])
    );
    expect(Option.map(proposed, ({ request: kept }) => kept)).toEqual(
      Option.some(request)
    );
  });

  it("proposes nothing when Availability finds no free time", async () => {
    const { run } = harness([]);
    expect(
      await run((proposals) =>
        proposals.propose(
          { userId: "user", organizationId: "org" },
          request,
          LONDON
        )
      )
    ).toEqual(Option.none());
  });

  it("proposes nothing, without asking Availability, when no calendar is granted", async () => {
    const { requests, run } = harness([open("2026-10-28T15:00:00Z")], false);
    expect(
      await run((proposals) =>
        proposals.propose(
          { userId: "user", organizationId: "org" },
          request,
          LONDON
        )
      )
    ).toEqual(Option.none());
    expect(requests).toEqual([]);
  });

  it("rechecks each offered slot and returns the ones no longer free", async () => {
    const wednesday = {
      start: new Date("2026-10-28T15:00:00Z"),
      end: new Date("2026-10-28T15:30:00Z"),
      label: "Wed 28 Oct 3pm GMT / 11am EDT",
    };
    const thursday = {
      start: new Date("2026-10-29T14:00:00Z"),
      end: new Date("2026-10-29T14:30:00Z"),
      label: "Thu 29 Oct 2pm GMT / 10am EDT",
    };
    const proposed: ProposedSlots = {
      request,
      slots: [wednesday, thursday],
      taken: [],
      computedAt: new Date(0),
    };
    const { requests, run } = harness([open("2026-10-28T15:00:00Z")]);
    expect(
      await run((proposals) =>
        proposals.recheck({ userId: "user", organizationId: "org" }, proposed)
      )
    ).toEqual([thursday]);
    expect(requests.map(({ window }) => window)).toEqual([
      { start: wednesday.start.getTime(), end: wednesday.end.getTime() },
      { start: thursday.start.getTime(), end: thursday.end.getTime() },
    ]);
  });
});
