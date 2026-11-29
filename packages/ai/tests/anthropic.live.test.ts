import { expect, test } from "bun:test";
import { gapTokenIds } from "@avazal/schema/mail/ai";
import { Clock, Effect, Either } from "effect";
import { checkDraft } from "../src/domain/drafts/check-draft";
import { draftPrompt } from "../src/domain/prompts/prompt";
import { DraftModel, DraftModelLive } from "../src/services/drafts/draft-model";

const HAIKU_INPUT_USD_PER_MILLION = 0.1;
const HAIKU_OUTPUT_USD_PER_MILLION = 0.5;

const thread = [
  {
    at: new Date("2026-10-16T15:00:00.000Z"),
    from: "Olive Owner",
    fromOwner: true,
    text: "Hi Maya, great to meet you at the summit. Happy to share more about the pilot.",
  },
  {
    at: new Date("2026-10-18T09:58:00.000Z"),
    from: "Maya Chen",
    fromOwner: false,
    text: "Thanks Olive! Two questions: what does the 50-seat tier cost per month, and could we do a call next week to walk the team through it? Also, are you open to a 30-day trial?",
  },
];

test("DraftModelLive decodes a real generateObject(Draft) reply with consistent gaps", async () => {
  const prompt = draftPrompt({
    owner: { email: "olive@acme.test", name: "Olive Owner" },
    instructions: "Keep replies short. Sign off as Olive.",
    examples: [
      {
        text: "Hi Maya, sounds good. Thursday works.\n\nOlive",
        toSender: true,
      },
      { text: "Thanks Sam, yes let's do it.\n\nOlive", toSender: false },
    ],
    thread,
    timeZone: "UTC",
    today: new Date("2026-10-19T12:00:00.000Z"),
  });

  const { generation, latencyMs } = await Effect.runPromise(
    Effect.gen(function* () {
      const started = yield* Clock.currentTimeMillis;
      const generated = yield* (yield* DraftModel).generate(prompt);
      return {
        generation: generated,
        latencyMs: (yield* Clock.currentTimeMillis) - started,
      };
    }).pipe(Effect.provide(DraftModelLive))
  );
  const check = checkDraft(generation.draft, {
    offeredTimes: [],
    ownerName: "Olive Owner",
    length: null,
    ownerStatements: [],
    signOff: null,
    signature: null,
    texts: [prompt.user],
  });
  const costUsd =
    (generation.usage.inputTokens * HAIKU_INPUT_USD_PER_MILLION +
      generation.usage.outputTokens * HAIKU_OUTPUT_USD_PER_MILLION) /
    1_000_000;

  console.log(JSON.stringify(generation.draft, null, 1));
  console.log(
    `model=${generation.model} latency=${latencyMs}ms input=${generation.usage.inputTokens} output=${generation.usage.outputTokens} cost=$${costUsd.toFixed(6)} check=${Either.isRight(check) ? "pass" : check.left.rule}`
  );

  expect(generation.draft.body.length > 0).toBe(true);
  expect([...new Set(gapTokenIds(generation.draft.body))].sort()).toEqual(
    generation.draft.gaps.map((gap) => gap.id).sort()
  );
  expect(generation.usage.inputTokens > 500).toBe(true);
}, 60_000);
