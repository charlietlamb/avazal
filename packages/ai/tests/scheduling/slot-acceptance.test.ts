import { describe, expect, test } from "bun:test";
import { MeetingRequest, ProposedSlots } from "@avazal/schema/calendar/meeting";
import { Effect, Schema } from "effect";
import { makeDraftModelScripted } from "../../src/services/drafts/draft-model-scripted";
import { classifySlotReply } from "../../src/services/scheduling/slot-acceptances";

const today = new Date("2026-10-26T12:00:00Z");

const slot = (start: string, label: string) => ({
  start,
  end: new Date(Date.parse(start) + 30 * 60_000).toISOString(),
  label,
});

const offered = Schema.decodeUnknownSync(ProposedSlots)({
  request: {
    durationMinutes: 30,
    window: { from: "2026-10-27", to: "2026-10-30" },
    excludedDays: [],
    attendees: [],
    theirTimeZone: null,
    confidence: 0.9,
  },
  slots: [
    slot("2026-10-27T14:00:00.000Z", "Tue 27 Oct, 2pm GMT"),
    slot("2026-10-29T14:00:00.000Z", "Thu 29 Oct, 2pm GMT"),
  ],
  taken: [],
  computedAt: today.toISOString(),
});

const friday = Schema.decodeUnknownSync(MeetingRequest)({
  durationMinutes: 30,
  window: { from: "2026-10-30", to: "2026-10-30" },
  excludedDays: [],
  attendees: [],
  theirTimeZone: null,
  confidence: 0.9,
});

const run = (text: string, outputs: readonly unknown[]) => {
  const scripted = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "no draft scripted",
  }));
  scripted.scriptAcceptance(
    ...outputs.map((value) => ({ _tag: "Object" as const, value }))
  );
  return Effect.runPromise(
    classifySlotReply({
      thread: [
        {
          at: new Date("2026-10-26T09:00:00Z"),
          from: "Maya Patel",
          fromOwner: false,
          text,
        },
      ],
      offered,
      timeZone: "Europe/London",
      today,
    }).pipe(Effect.provide(scripted.layer))
  ).then((acceptance) => ({
    acceptance,
    prompts: scripted.acceptancePrompts(),
  }));
};

describe("classifySlotReply", () => {
  test("Thursday works! accepts the offered Thursday slot", async () => {
    const { acceptance, prompts } = await run("Thursday works!", [
      { kind: "accepted", slotId: "2026-10-29T14:00:00.000Z", request: null },
    ]);
    expect(acceptance).toEqual({
      _tag: "Accepted",
      slotId: "2026-10-29T14:00:00.000Z",
    });
    expect(prompts[0]?.user).toContain("Thu 29 Oct, 2pm GMT");
  });

  test("Neither works, how about Friday? counter-proposes Friday", async () => {
    const { acceptance } = await run("Neither works, how about Friday?", [
      { kind: "counter", slotId: null, request: friday },
    ]);
    expect(acceptance).toEqual({ _tag: "CounterProposed", request: friday });
  });

  test("a declined reply is Declined", async () => {
    const { acceptance } = await run("None of these work, sorry", [
      { kind: "declined", slotId: null, request: null },
    ]);
    expect(acceptance).toEqual({ _tag: "Declined" });
  });

  test("a slot that was never offered is Unclear", async () => {
    const { acceptance } = await run("Monday works", [
      { kind: "accepted", slotId: "2026-11-02T09:00:00.000Z", request: null },
    ]);
    expect(acceptance).toEqual({ _tag: "Unclear" });
  });

  test("a model failure is Unclear", async () => {
    const { acceptance } = await run("Thursday works!", [{ nope: true }]);
    expect(acceptance).toEqual({ _tag: "Unclear" });
  });
});
