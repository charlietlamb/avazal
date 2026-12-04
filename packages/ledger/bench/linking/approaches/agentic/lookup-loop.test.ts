import { expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkJudgeShape } from "../../../../src/links/judge";
import { budgetJudge } from "./judge-budget";
import { investigate } from "./lookup-loop";

const fakeJudge = (
  answers: (state: unknown) => Record<string, number>
): LinkJudgeShape["decide"] =>
  Effect.fnUntraced(function* (state) {
    yield* Effect.void;
    return {
      answers: answers(state),
      costUsd: 0,
      model: "fake",
      ms: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  });

test("observes the first read before choosing the second, then stops", async () => {
  const reads: string[] = [];
  const lookup = (key: string) => ({
    description: key,
    read: () => {
      reads.push(key);
      return key;
    },
  });
  const observations = await Effect.runPromise(
    investigate(
      {
        thread: lookup("thread"),
        paths: lookup("paths"),
        deploy: lookup("deploy"),
      },
      fakeJudge((state) => ({
        "evidence-gap": 0.9,
        [Object.hasOwn(state as object, "thread")
          ? "lookup/paths"
          : "lookup/thread"]: 0.9,
      })),
      (state) => state
    )
  );
  expect(reads).toEqual(["thread", "paths"]);
  expect(observations).toEqual({ thread: "thread", paths: "paths" });
});

test("missing, conflicting, or out-of-menu answers never execute a read", async () => {
  const lookup = {
    description: "thread",
    read: () => {
      throw new Error("must not read");
    },
  };
  const cases: Record<string, number>[] = [
    { "lookup/thread": 0.99 },
    { "evidence-gap": 1, "lookup/unknown": 1 },
    { "evidence-gap": 1, "lookup/thread": 0.5, "lookup/stop": 0.5 },
  ];
  for (const answers of cases) {
    expect(
      await Effect.runPromise(
        investigate(
          { thread: lookup },
          fakeJudge(() => answers),
          () => ""
        )
      )
    ).toEqual({});
  }
});

test("focal budget refuses excess bytes and calls before invoking the broker", async () => {
  let calls = 0;
  const decide = budgetJudge(
    fakeJudge(() => {
      calls += 1;
      return {};
    })
  );
  const denied = await Effect.runPromise(
    Effect.flip(decide("😀".repeat(12_000), []))
  );
  expect(denied.reason).toBe("agentic focal budget");
  await Effect.runPromise(Effect.forEach([1, 2, 3, 4], (i) => decide(i, [])));
  expect((await Effect.runPromise(Effect.flip(decide(5, [])))).reason).toBe(
    "agentic focal budget"
  );
  expect(calls).toBe(4);
});
