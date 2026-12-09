import { describe, expect, test } from "bun:test";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { nextRunState, RunState } from "@avazal/harnesses/schema/run-state";
import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { assertProperty } from "@avazal/testing/property/runs";
import { Array as Arr, FastCheck, Option } from "effect";
import {
  NO_REASON,
  outcomeOf,
  runOutcomeOf,
  settledOutcomes,
} from "./run-outcomes";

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

describe("runOutcomeOf", () => {
  const reported = (
    status: "done" | "failed",
    summary: string,
    outcomes: Extract<RunEvent, { _tag: "Reported" }>["outcomes"] = []
  ): RunEvent => ({
    _tag: "Reported",
    summary,
    status,
    outcomes,
    source: "agent",
  });

  test("a finished run keeps its report as the one-line outcome", () => {
    expect(
      runOutcomeOf([
        { _tag: "StateChanged", state: "working" },
        reported("done", "Drafted a reply in #support"),
        { _tag: "StateChanged", state: "done" },
      ])
    ).toEqual({
      summary: "Drafted a reply in #support",
      failure: null,
      outputs: [],
    });
  });

  test("the last report decides the output links", () => {
    const pr = { label: "Fix login", url: "https://github.com/a/b/pull/1" };
    expect(
      runOutcomeOf([
        reported("done", "Opened a draft", [{ label: "Draft" }]),
        reported("done", "Opened a pull request", [pr]),
        { _tag: "StateChanged", state: "done" },
      ]).outputs
    ).toEqual([pr]);
  });

  test("a failed run names the state's reason and the failed step", () => {
    expect(
      runOutcomeOf([
        {
          _tag: "StepStarted",
          stepId: RunStepId.make("s"),
          kind: "tool",
          title: "Post",
        },
        {
          _tag: "StepFinished",
          stepId: RunStepId.make("s"),
          outcome: "failed",
          summary: "not_in_channel",
        },
        {
          _tag: "StateChanged",
          state: "failed",
          detail: "Couldn't post in #eng",
        },
      ])
    ).toEqual({
      summary: null,
      failure: { reason: "Couldn't post in #eng", detail: "not_in_channel" },
      outputs: [],
    });
  });

  test("a failed report stands in for a missing state reason", () => {
    expect(
      runOutcomeOf([
        reported("failed", "Linear rejected the key"),
        { _tag: "StateChanged", state: "failed" },
      ])
    ).toEqual({
      summary: "Linear rejected the key",
      failure: { reason: "Linear rejected the key", detail: null },
      outputs: [],
    });
  });

  test("a failure with nothing said still has a reason", () => {
    expect(
      runOutcomeOf([{ _tag: "StateChanged", state: "failed" }]).failure
    ).toEqual({ reason: NO_REASON, detail: null });
  });
});
