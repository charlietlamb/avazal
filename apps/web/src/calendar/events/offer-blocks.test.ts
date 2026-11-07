import { describe, expect, test } from "bun:test";
import type { DraftTimes, ProposedSlot } from "@avazal/schema/mail/ai";
import { offerBlocks, offeredDay } from "@/calendar/events/offer-blocks";

const LONDON = "Europe/London";
const THURSDAY = { year: 2026, month: 10, day: 29 };

const slot = (start: string, end: string, label: string): ProposedSlot => ({
  start: new Date(start),
  end: new Date(end),
  label,
});

const tue = slot(
  "2026-10-27T15:00:00Z",
  "2026-10-27T15:30:00Z",
  "Tue 27 Oct 3pm GMT"
);
const thu = slot(
  "2026-10-29T14:00:00Z",
  "2026-10-29T15:00:00Z",
  "Thu 29 Oct 2pm GMT"
);
const thuLate = slot(
  "2026-10-29T16:00:00Z",
  "2026-10-29T16:30:00Z",
  "Thu 29 Oct 4pm GMT"
);

const times = (taken: readonly ProposedSlot[]): DraftTimes => ({
  slots: [tue, thu, thuLate],
  taken,
});

describe("offerBlocks", () => {
  test("places only the day's offered times, marking the booked ones", () => {
    expect(offerBlocks(times([thu]), THURSDAY, LONDON)).toEqual([
      { slot: thu, taken: true, top: 14 / 24, height: 1 / 24 },
      { slot: thuLate, taken: false, top: 16 / 24, height: 0.5 / 24 },
    ]);
  });

  test("no draft times places nothing", () => {
    expect(offerBlocks(null, THURSDAY, LONDON)).toEqual([]);
  });
});

describe("offeredDay", () => {
  test("is the first offered time that is still free", () => {
    expect(offeredDay(times([tue]), LONDON)).toEqual(THURSDAY);
  });

  test("is undefined without free offered times", () => {
    expect(offeredDay(times([tue, thu, thuLate]), LONDON)).toBeUndefined();
    expect(offeredDay(null, LONDON)).toBeUndefined();
  });
});
