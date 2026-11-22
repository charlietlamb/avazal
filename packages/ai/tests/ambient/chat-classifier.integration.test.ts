import { expect } from "bun:test";
import { BillingOff } from "@avazal/billing/ports/billing";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "@avazal/chat/testing/chat-fixtures";
import type { Classification } from "@avazal/schema/ambient/classification";
import { it } from "@avazal/testing/effect-test";
import { Clock, Duration, Effect, Layer } from "effect";
import { Question } from "../../src/domain/questions";
import {
  AmbientLabels,
  AmbientLabelsLive,
} from "../../src/repositories/ambient/ambient-labels";
import {
  ChatClassifier,
  ChatClassifierLive,
} from "../../src/services/ambient/chat-classifier";
import { LabelHooks } from "../../src/services/ambient/label-hooks";
import { makeJevMemory } from "../../src/services/jev/jev-memory";

const CHANNEL = x("C0SUPPORT");
const LATENCY = Duration.millis(150);
const P95_BUDGET_MS = 5000;

const textOf = (state: unknown) =>
  (state as { message: { text: string } }).message.text;

const jev = makeJevMemory(
  (request) =>
    textOf(request.state).includes("down")
      ? {
          message_type: { bug: 0.92, other: 0.08 },
          is_incident: 0.85,
          asks_action: 0.3,
        }
      : {
          message_type: { question: 0.9, other: 0.1 },
          is_incident: 0.02,
          asks_action: 0.88,
          about_export: 0.7,
        },
  LATENCY
);

const Harness = ChatClassifierLive.pipe(
  Layer.provideMerge(Layer.mergeAll(AmbientLabelsLive, BillingOff, jev.layer)),
  Layer.provideMerge(ChatTestLive)
);

const seed = (slug: string, texts: readonly string[]) =>
  Effect.gen(function* () {
    const { accountId, apply, owner } = yield* setUpWorkspace(slug);
    const messages = texts.map((text, index) =>
      message(`17322661${String(index).padStart(2, "0")}.000100`, text)
    );
    yield* apply([
      conversation(CHANNEL),
      joined(CHANNEL),
      ...messages.map((sent) => upsert(sent, CHANNEL)),
    ]);
    const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
      CHANNEL,
    ]);
    const conversationId = ids.get(CHANNEL);
    if (conversationId === undefined) {
      return yield* Effect.die("conversation missing");
    }
    return {
      organizationId: owner.organizationId,
      jobs: messages.map((sent) => ({
        _tag: "ChatClassify" as const,
        organizationId: owner.organizationId,
        conversationId,
        messageId: sent.id,
      })),
    };
  });

const labelsOf = (organizationId: string) =>
  Effect.flatMap(AmbientLabels, (labels) =>
    labels.recent(organizationId, new Date(0))
  );

it.live(Harness, 60_000)("ChatClassifier", (it) => {
  it.effect("asks the three questions in one call and stores one label", () =>
    Effect.gen(function* () {
      jev.reset();
      const classifier = yield* ChatClassifier;
      const { organizationId, jobs } = yield* seed("ambient_label", [
        "Is the CSV export still broken for anyone?",
      ]);
      const [job] = jobs;
      if (job === undefined) {
        return yield* Effect.die("no job");
      }

      const first = yield* classifier.classifyAttempt(job, 1);
      const again = yield* classifier.classifyAttempt(job, 1);

      expect([first, again]).toEqual(["classified", "unchanged"]);
      expect(jev.calls().map((call) => Object.keys(call.questions))).toEqual([
        ["message_type", "is_incident", "asks_action"],
      ]);
      expect(yield* labelsOf(organizationId)).toMatchObject([
        {
          type: "question",
          typeP: 0.9,
          incidentP: 0.02,
          asksActionP: 0.88,
          source: "jev",
          model: "jev-memory",
        },
      ]);
    })
  );

  it.effect("short acknowledgements are labelled by rule without a model", () =>
    Effect.gen(function* () {
      jev.reset();
      const classifier = yield* ChatClassifier;
      const { organizationId, jobs } = yield* seed("ambient_rule", ["thanks!"]);
      const results = yield* Effect.forEach(jobs, (job) =>
        classifier.classifyAttempt(job, 1)
      );

      expect(results).toEqual(["ruled"]);
      expect(jev.calls()).toEqual([]);
      expect(yield* labelsOf(organizationId)).toMatchObject([
        { type: "other", source: "rule" },
      ]);
    })
  );

  it.effect(
    "R5: a failing model never raises a level, retries, then stores a fallback that reaches no hook",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const classifier = yield* ChatClassifier;
        const labelled: Classification[] = [];
        const hooks = LabelHooks.of({
          questions: () => Effect.succeed({}),
          labelled: (_, label) => Effect.sync(() => labelled.push(label)),
        });
        const { organizationId, jobs } = yield* seed("ambient_fallback", [
          "Production is down for every customer right now",
        ]);
        const [job] = jobs;
        if (job === undefined) {
          return yield* Effect.die("no job");
        }
        jev.overloadNext(1000);

        const early = yield* classifier
          .classifyAttempt(job, 1)
          .pipe(Effect.provideService(LabelHooks, hooks), Effect.flip);
        const beforeLast = yield* labelsOf(organizationId);
        const last = yield* classifier
          .classifyAttempt(job, 3)
          .pipe(Effect.provideService(LabelHooks, hooks));
        jev.reset();

        expect(early._tag).toBe("JevError");
        expect(beforeLast).toEqual([]);
        expect(last).toBe("fallback");
        const [stored] = yield* labelsOf(organizationId);
        expect(stored).toMatchObject({
          type: "other",
          typeP: 0,
          source: "fallback",
        });
        expect(stored?.incidentP).toBeUndefined();
        expect(stored?.asksActionP).toBeUndefined();
        expect(labelled).toEqual([]);
      })
  );

  it.effect(
    "hook questions join the same decide call and the hook sees the answers after the write",
    () =>
      Effect.gen(function* () {
        jev.reset();
        const classifier = yield* ChatClassifier;
        const seen: unknown[] = [];
        const hooks = LabelHooks.of({
          questions: () =>
            Effect.succeed({
              about_export: Question.noul({
                instructions: "Is the newest message about the CSV export?",
                criteria: { true: "It is.", false: "It is not." },
              }),
            }),
          labelled: (target, label, answers) =>
            Effect.flatMap(AmbientLabels, (labels) =>
              labels.exists(target.message)
            ).pipe(
              Effect.map((stored) =>
                seen.push({ stored, type: label.type, answers })
              )
            ),
        });
        const { jobs } = yield* seed("ambient_hooks", [
          "Is the CSV export still broken for anyone?",
        ]);
        yield* Effect.forEach(jobs, (job) =>
          classifier
            .classifyAttempt(job, 1)
            .pipe(Effect.provideService(LabelHooks, hooks))
        );

        expect(jev.calls().map((call) => Object.keys(call.questions))).toEqual([
          ["about_export", "message_type", "is_incident", "asks_action"],
        ]);
        expect(seen).toMatchObject([
          {
            stored: true,
            type: "question",
            answers: { about_export: 0.7 },
          },
        ]);
      })
  );

  it.effect("p95 from job to label is under 5s on the fake model", () =>
    Effect.gen(function* () {
      jev.reset();
      const classifier = yield* ChatClassifier;
      const { jobs } = yield* seed(
        "ambient_p95",
        Array.from(
          { length: 40 },
          (_, index) => `Is build ${index} still failing on main for you?`
        )
      );
      const timings = yield* Effect.forEach(
        jobs,
        (job) =>
          Effect.gen(function* () {
            const started = yield* Clock.currentTimeMillis;
            yield* classifier.classifyAttempt(job, 1);
            return (yield* Clock.currentTimeMillis) - started;
          }),
        { concurrency: 10 }
      );
      const sorted = timings.toSorted((a, b) => a - b);
      const p95 =
        sorted[Math.ceil(sorted.length * 0.95) - 1] ?? Number.POSITIVE_INFINITY;

      expect(jev.calls().length).toBe(40);
      expect(p95).toBeLessThan(P95_BUDGET_MS);
    })
  );
});
