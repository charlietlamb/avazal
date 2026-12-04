import { expect, test } from "bun:test";
import { Effect } from "effect";
import { JudgeError, type LinkJudgeShape } from "../../../../src/links/judge";
import { runArm } from "./experiment";

const criteria = {
  discusses: "The focal discusses the entity",
  touches: "The focal reports on multiple entities",
};
const candidates = [
  {
    target: "work",
    level: "work",
    criteria: { belongs: "Fits this work item" },
  },
  { target: "decoy", level: "exact", criteria },
  { target: "related", level: "exact", criteria },
] as const;
const reply = (answers: Record<string, number>) =>
  Effect.succeed({
    answers,
    costUsd: 0,
    model: "scripted",
    ms: 0,
    usage: { inputTokens: 0, outputTokens: 0 },
  });

const asOfCase = {
  candidates,
  lookups: {
    thread: {
      description: "An earlier thread message",
      read: () => "We rolled back the migration, not the copy edit.",
    },
  },
  state: (observations: Readonly<Record<string, string>>) => observations,
};
const prior = {
  "candidate-0": 0.95,
  "candidate-1": 0.7,
  "candidate-1-relation/discusses": 0.9,
  "candidate-2": 0.6,
  "candidate-2-relation/discusses": 0.9,
};

test("cascade rejudges only its middle band and preserves the clear work link", async () => {
  let rejudged = false;
  const judge: LinkJudgeShape["decide"] = (state, questions) => {
    if (questions[0]?.name === "evidence-gap") {
      return reply({ "evidence-gap": 0.97, "lookup/thread": 0.94 });
    }
    if (Object.hasOwn(state as object, "thread")) {
      expect(questions).toHaveLength(4);
      expect(questions[0]?.instructions).toContain('"decoy"');
      rejudged = true;
      return reply({
        "candidate-0": 0.15,
        "candidate-0-relation/discusses": 0.9,
        "candidate-1": 0.97,
        "candidate-1-relation/discusses": 0.92,
      });
    }
    return reply(prior);
  };
  const result = await Effect.runPromise(runArm("cascade", asOfCase, judge));
  expect(rejudged).toBe(true);
  expect(result.rows.map(({ candidate }) => candidate.target)).toEqual([
    "work",
    "related",
  ]);
  expect(result.readKeys).toEqual(["thread"]);
  expect(result.routed).toEqual(["exact"]);
});

test("a denied lookup preserves the prior suggestion without retrying", async () => {
  const judge: LinkJudgeShape["decide"] = (_, questions) =>
    questions[0]?.name === "evidence-gap"
      ? Effect.fail(new JudgeError({ reason: "budget exhausted" }))
      : reply(prior);
  const result = await Effect.runPromise(runArm("cascade", asOfCase, judge));
  expect(result.rows.map(({ candidate }) => candidate.target)).toEqual([
    "work",
    "decoy",
  ]);
  expect(result.readKeys).toEqual([]);
  expect(result.failed).toBe(true);
});
