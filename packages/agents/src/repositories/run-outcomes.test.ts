import { describe, expect, test } from "bun:test";
import {
  type Envelope,
  nextRunState,
  RunState,
} from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { assertProperty } from "@avazal/testing/property/runs";
import { Array as Arr, FastCheck, Option } from "effect";
import { outcomeOf, settledOutcomes } from "./run-outcomes";

const RUN_ID = AgentRunId.make("arun_outcomes");

const states = (...next: readonly RunState[]): readonly Envelope[] =>
  next.map((state, index) => ({
    runId: RUN_ID,
    seq: index + 1,
    at: new Date(0),
    event: { _tag: "StateChanged", state },
  }));

const arbitraryState = FastCheck.constantFrom(...RunState.literals);

const outcomes = (previous: RunState, ...next: readonly RunState[]) =>
  settledOutcomes(previous, states(...next)).map(({ outcome }) => outcome);

describe("settledOutcomes", () => {
  test("RS-02: review then done settles finished once", () => {
    expect(outcomes("working", "review", "done")).toEqual(["finished"]);
  });

  test("RS-03: asking twice settles asks twice", () => {
    expect(
      outcomes("working", "needs_input", "working", "needs_input")
    ).toEqual(["asks", "asks"]);
  });

  test("undoing a done run settles nothing", () => {
    expect(outcomes("done", "undone", "done")).toEqual([]);
  });

  test("appending into each settling state fires once", () => {
    expect(outcomes("working", "needs_input")).toEqual(["asks"]);
    expect(outcomes("working", "done")).toEqual(["finished"]);
    expect(outcomes("working", "failed")).toEqual(["failed"]);
  });

  test("states without an outcome settle nothing", () => {
    expect(outcomes("queued", "working", "cancelled")).toEqual([]);
    expect(outcomes("working", "working")).toEqual([]);
  });

  test("a final state ignores later states", () => {
    expect(outcomes("failed", "working", "done")).toEqual([]);
  });

  test("events that are not state changes settle nothing", () => {
    const delta: Envelope = {
      runId: RUN_ID,
      seq: 1,
      at: new Date(0),
      event: { _tag: "TextDelta", partId: "p", delta: "x" },
    };
    expect(settledOutcomes("working", [delta])).toEqual([]);
  });

  test("RS-01: settles equal the outcome changes, keyed by the settling seq", () => {
    assertProperty(
      FastCheck.property(
        arbitraryState,
        FastCheck.array(arbitraryState, { maxLength: 20 }),
        (previous, next) => {
          const trail = Arr.scan(next, previous, nextRunState);
          const expected = next.flatMap((_, index) => {
            const before = outcomeOf(trail[index] ?? previous);
            const after = outcomeOf(trail[index + 1] ?? previous);
            return Option.isSome(after) && !Option.contains(before, after.value)
              ? [index + 1]
              : [];
          });
          const settled = settledOutcomes(previous, states(...next));
          expect(settled.map(({ seq }) => seq)).toEqual(expected);
          expect(
            settled.every(
              ({ seq }, index) => seq > (settled[index - 1]?.seq ?? 0)
            )
          ).toBe(true);
        }
      )
    );
  });
});
