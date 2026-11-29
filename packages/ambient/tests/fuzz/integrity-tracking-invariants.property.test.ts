import { describe, expect, test } from "bun:test";
import type { TrackingRow } from "@avazal/chat/repositories/messages/chat-tracking";
import { MemberId } from "@avazal/schema/principal";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { Array as Arr, FastCheck as fc, Option } from "effect";
import {
  advance,
  stageOf,
  type TrackEvent,
  type TrackingKey,
} from "../../src/domain/assistant/tracking";

const KEY: TrackingKey = {
  organizationId: "org_fuzz",
  conversationId: "chcv_fuzz",
  messageId: "1.000100",
  workspaceId: "chws_fuzz",
};

const MEMBERS = ["mem_a", "mem_b", "mem_c"].map((id) => MemberId.make(id));

const FIRST = MemberId.make("mem_a");

const member = fc.constantFrom(...MEMBERS);

const event = fc.oneof(
  member.map((by): TrackEvent => ({ _tag: "Claimed", by })),
  member.map((by): TrackEvent => ({ _tag: "Released", by })),
  fc
    .tuple(member, fc.constantFrom("arun_1", "arun_2"))
    .map(([by, runId]): TrackEvent => ({ _tag: "Started", by, runId })),
  fc.constant<TrackEvent>({ _tag: "Watched" }),
  fc.constant<TrackEvent>({ _tag: "Done" }),
  fc
    .constantFrom("arun_1", "arun_2")
    .map((runId): TrackEvent => ({ _tag: "RunLinked", runId })),
  fc
    .constantFrom("ENG-1", "ENG-2")
    .map((issueId): TrackEvent => ({ _tag: "IssueLinked", issueId })),
  fc.constant<TrackEvent>({ _tag: "Shipped", at: new Date(0) }),
  fc
    .constantFrom("d1", "d2")
    .map((draftId): TrackEvent => ({ _tag: "Told", at: new Date(0), draftId }))
);

const events = fc.array(event, { minLength: 1, maxLength: 14 });

const at = (index: number) => new Date(1_700_000_000_000 + index * 1000);

const timed = (raw: TrackEvent, index: number): TrackEvent =>
  raw._tag === "Shipped" || raw._tag === "Told"
    ? { ...raw, at: at(index) }
    : raw;

const replay = (sequence: readonly TrackEvent[]) =>
  Arr.reduce(sequence, Option.none<TrackingRow>(), (row, raw, index) => {
    const next = advance(KEY, row, timed(raw, index), at(index));
    return Option.isSome(next) ? next : row;
  });

const holds = (
  row: Option.Option<TrackingRow>,
  invariant: (found: TrackingRow) => boolean
) => Option.match(row, { onNone: () => true, onSome: invariant });

const RUNS = 400;

describe("tracking row invariants", () => {
  test(
    "CC-01: whoever claims first keeps the ask, however many others claim after, until they release it",
    () => {
      assertProperty(
        fc.property(
          fc.array(member, { minLength: 2, maxLength: 8 }),
          (claimers) => {
            const final = replay(
              claimers.map((by): TrackEvent => ({ _tag: "Claimed", by }))
            );
            expect(Option.map(final, (row) => row.ownerMemberId)).toEqual(
              Option.some(claimers[0])
            );
          }
        ),
        { runs: RUNS }
      );
    },
    propertyTimeout(5, RUNS)
  );

  test(
    "a repeated event changes nothing: every event applied twice in a row equals once",
    () => {
      assertProperty(
        fc.property(events, event, (history, repeated) => {
          const before = replay(history);
          const once = advance(KEY, before, timed(repeated, 99), at(99));
          const settled = Option.isSome(once) ? once : before;
          const twice = advance(KEY, settled, timed(repeated, 99), at(100));
          expect(Option.isNone(twice)).toBe(true);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(5, RUNS)
  );

  test.failing(
    "CC-02: a done ask has a close time and no other ask has one",
    () => {
      assertProperty(
        fc.property(events, (sequence) => {
          const final = replay(sequence);
          expect(
            holds(
              final,
              (row) => (row.state === "done") === (row.closedAt !== null)
            )
          ).toBe(true);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(5, RUNS)
  );

  test.failing(
    "CC-03: an ask is never told before it shipped, and told is never earlier than shipped",
    () => {
      assertProperty(
        fc.property(events, (sequence) => {
          const final = replay(sequence);
          expect(
            holds(
              final,
              (row) =>
                row.toldAt === null ||
                (row.shippedAt !== null && row.toldAt >= row.shippedAt)
            )
          ).toBe(true);
          expect(
            holds(
              final,
              (row) => stageOf(row) !== "told" || row.shippedAt !== null
            )
          ).toBe(true);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(5, RUNS)
  );

  test("CC-03: shipped then told moves the stage to shipped and then told, in that order", () => {
    const claimed = replay([{ _tag: "Claimed", by: FIRST }]);
    const shipped = advance(
      KEY,
      claimed,
      { _tag: "Shipped", at: at(1) },
      at(1)
    );
    const told = advance(
      KEY,
      shipped,
      { _tag: "Told", at: at(2), draftId: "d1" },
      at(2)
    );
    expect(Option.map(shipped, stageOf)).toEqual(Option.some("shipped"));
    expect(Option.map(told, stageOf)).toEqual(Option.some("told"));
  });
});
