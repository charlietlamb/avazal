import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import type { CheckSources } from "../../src/domain/drafts/check-draft";
import { generateChecked } from "../../src/services/drafts/draft-attempts";
import {
  makeDraftModelScripted,
  type ScriptedOutput,
} from "../../src/services/drafts/draft-model-scripted";

const sources: CheckSources = {
  offeredTimes: [],
  ownerName: "Sam Rivera",
  length: { target: 14, floor: 10, ceiling: 26 },
  ownerStatements: [],
  signOff: null,
  signature: null,
  texts: ["Can you share the updated runway number before Thursday?"],
};

const prompt = { system: "system", user: "user" };

const draft = (body: string) => ({
  _tag: "Object" as const,
  value: { body, gaps: [] },
});

const SHORT = "Hi Priya,\n\nSounds good.\n\nBest,\nSam";
const LONG =
  "Hi Priya,\n\nThanks for the nudge, the agenda looks good to me too.\n\nBest,\nSam";
const COMMITTED =
  "Hi Priya,\n\nThanks for the nudge. I'll be there on Thursday with everything.\n\nBest,\nSam";

const run = (...outputs: ScriptedOutput[]) => {
  const model = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "unscripted",
  }));
  model.script(...outputs);
  return Effect.runPromise(
    generateChecked({ prompt, sources }).pipe(Effect.provide(model.layer))
  ).then((outcome) => ({ outcome, prompts: model.prompts() }));
};

describe("generateChecked", () => {
  test("retries a short draft and keeps the longer retry", async () => {
    const { outcome, prompts } = await run(draft(SHORT), draft(LONG));
    expect(prompts).toHaveLength(2);
    expect(prompts[1]?.user).toContain("shorter than the examples");
    expect(outcome._tag === "Accepted" && outcome.draft.body).toBe(LONG);
  });

  test("keeps a short draft when the retry is still short", async () => {
    const { outcome } = await run(draft(SHORT), draft(SHORT));
    expect(outcome._tag).toBe("Accepted");
  });

  test("keeps the short first draft when the retry breaks a hard rule", async () => {
    const { outcome } = await run(draft(SHORT), draft(COMMITTED));
    expect(outcome._tag === "Accepted" && outcome.draft.body).toBe(SHORT);
  });

  test("fails when both attempts break a hard rule", async () => {
    const { outcome } = await run(draft(COMMITTED), draft(COMMITTED));
    expect(outcome._tag === "Failed" && outcome.reason).toBe(
      "check:committed_date"
    );
  });
});

describe("generateChecked length ceiling", () => {
  test("retries a long draft and keeps the shorter retry", async () => {
    const long = `Hi Priya,\n\n${"Thanks for the nudge, the agenda looks good. ".repeat(4)}\n\nBest,\nSam`;
    const { outcome, prompts } = await run(draft(long), draft(LONG));
    expect(prompts[1]?.user).toContain("much longer than the examples");
    expect(outcome._tag === "Accepted" && outcome.draft.body).toBe(LONG);
  });
});

describe("generateChecked keeps every answer", () => {
  test("keeps the short first draft when the retry drops a gap", async () => {
    const withGap = (body: string) => ({
      _tag: "Object" as const,
      value: {
        body,
        gaps: [{ id: 1, label: "Runway", question: "What is the runway?" }],
      },
    });
    const short = withGap("Hi Priya,\n\nRunway: {{gap:1}}.\n\nBest,\nSam");
    const { outcome } = await run(short, draft(LONG));
    expect(outcome._tag === "Accepted" && outcome.draft.gaps).toHaveLength(1);
  });
});
