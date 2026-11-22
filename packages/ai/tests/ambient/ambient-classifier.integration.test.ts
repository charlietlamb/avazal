import { expect } from "bun:test";
import { AmbientLabels } from "@avazal/ambient/services/labels";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Duration, Effect } from "effect";
import { AmbientClassifier } from "../../src/services/ambient/ambient-classifier";
import {
  AmbientHarness,
  addTrigger,
  jev,
  scriptJev,
  takeMatches,
  workspace,
} from "./ambient-harness";

const CHECKOUT = "checkout is failing for every EU customer since the deploy";
const LUNCH = "anyone up for lunch at the usual place today?";

const classify = (
  organizationId: string,
  conversationId: ConversationId,
  messageId: ExternalId,
  attempt = 1
) =>
  Effect.flatMap(AmbientClassifier, (classifier) =>
    classifier.classifyAttempt(
      { _tag: "ClassifyChat", organizationId, conversationId, messageId },
      attempt
    )
  );

const questionKeys = () =>
  jev.calls().map((call) => Object.keys(call.questions).toSorted());

const shadowOf = (admin: Parameters<AmbientLabels["Type"]["shadow"]>[0]) =>
  Effect.flatMap(AmbientLabels, (labels) => labels.shadow(admin));

const reset = Effect.gen(function* () {
  jev.reset();
  yield* takeMatches;
  scriptJev({
    [CHECKOUT]: {
      message_type: { bug: 0.92, question: 0.05, request: 0.03 },
      is_incident: 0.8,
      asks_action: 0.4,
      about_1: 0.95,
    },
    [LUNCH]: {
      message_type: { question: 0.7, other: 0.3 },
      about_1: 0.02,
    },
  });
});

it.live(AmbientHarness, 60_000)("ambient chat classification", (it) => {
  it.effect(
    "about questions ride the single decide call and the match is recorded",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-match");
        const trigger = yield* addTrigger(admin, [
          { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
          { fieldId: "about", op: { _tag: "Contains", text: "checkout" } },
        ]);
        const bug = yield* post("1.000100", CHECKOUT);
        const lunch = yield* post("1.000200", LUNCH);

        expect(yield* classify(admin.organizationId, conversationId, bug)).toBe(
          "labelled"
        );
        expect(
          yield* classify(admin.organizationId, conversationId, lunch)
        ).toBe("labelled");

        expect(questionKeys()).toEqual([
          ["about_1", "asks_action", "is_incident", "message_type"],
          ["about_1", "asks_action", "is_incident", "message_type"],
        ]);
        expect(
          (yield* takeMatches).map((match) => [
            match.trigger.id,
            match.conversationId,
            match.messageId,
            match.threadId,
          ])
        ).toEqual([[trigger.id, conversationId, bug, bug]]);
        const shadow = yield* shadowOf(admin);
        expect(
          shadow.map((label) => [
            label.message.id,
            label.type,
            label.source,
            label.matches.map(({ name }) => name),
          ])
        ).toEqual([
          [lunch, "question", "jev", []],
          [bug, "bug", "jev", ["Checkout bugs"]],
        ]);
      })
  );

  it.effect("a disabled trigger never matches and adds no about question", () =>
    Effect.gen(function* () {
      yield* reset;
      const { admin, conversationId, post } = yield* workspace("amb-off");
      yield* addTrigger(
        admin,
        [{ fieldId: "about", op: { _tag: "Contains", text: "checkout" } }],
        false
      );
      const bug = yield* post("2.000100", CHECKOUT);
      yield* classify(admin.organizationId, conversationId, bug);
      expect(questionKeys()).toEqual([
        ["asks_action", "is_incident", "message_type"],
      ]);
      expect(yield* takeMatches).toEqual([]);
    })
  );

  it.effect(
    "R5: a model that keeps failing writes a fallback label that matches nothing",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-fail");
        yield* addTrigger(admin, [
          { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
        ]);
        const bug = yield* post("3.000100", CHECKOUT);

        jev.overloadNext(100);
        const early = yield* Effect.flip(
          classify(admin.organizationId, conversationId, bug, 1)
        );
        expect(early._tag).toBe("JevError");
        expect(yield* shadowOf(admin)).toEqual([]);

        expect(
          yield* classify(admin.organizationId, conversationId, bug, 3)
        ).toBe("labelled");
        jev.reset();
        const [label] = yield* shadowOf(admin);
        expect([label?.type, label?.source, label?.matches]).toEqual([
          "other",
          "fallback",
          [],
        ]);
        expect(yield* takeMatches).toEqual([]);
      })
  );

  it.effect(
    "R1: labelling is additive, idempotent, and skips history and apps",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-add");
        const db = yield* Database;
        const bug = yield* post("4.000100", CHECKOUT);
        const old = yield* post("4.000200", CHECKOUT, {
          sentAt: new Date(Date.now() - Duration.toMillis("1 hour")),
        });
        const app = yield* post("4.000300", "Deploy finished for checkout", {
          app: true,
        });
        const before = yield* Effect.promise(() =>
          db
            .select()
            .from(chatMessage)
            .where(eq(chatMessage.conversationId, conversationId))
        );

        const run = (id: ExternalId) =>
          classify(admin.organizationId, conversationId, id);
        expect([
          yield* run(bug),
          yield* run(bug),
          yield* run(old),
          yield* run(app),
        ]).toEqual(["labelled", "unchanged", "skipped", "labelled"]);
        expect(jev.calls().length).toBe(1);
        expect(
          (yield* shadowOf(admin)).map((label) => [
            label.message.id,
            label.source,
          ])
        ).toEqual([
          [app, "rule"],
          [bug, "jev"],
        ]);
        expect(
          yield* Effect.promise(() =>
            db
              .select()
              .from(chatMessage)
              .where(eq(chatMessage.conversationId, conversationId))
          )
        ).toEqual(before);
      })
  );

  it.effect("p95 classification stays under 5s on the fake model", () =>
    Effect.gen(function* () {
      yield* reset;
      const { admin, conversationId, post } = yield* workspace("amb-p95");
      yield* addTrigger(admin, [
        { fieldId: "about", op: { _tag: "Contains", text: "checkout" } },
      ]);
      const timings: number[] = [];
      for (let index = 0; index < 40; index++) {
        const id = yield* post(
          `5.${String(index).padStart(6, "0")}`,
          index % 2 === 0 ? CHECKOUT : LUNCH
        );
        const start = yield* Clock.currentTimeMillis;
        yield* classify(admin.organizationId, conversationId, id);
        timings.push((yield* Clock.currentTimeMillis) - start);
      }
      const sorted = timings.toSorted((a, b) => a - b);
      const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0;
      expect(p95).toBeLessThan(5000);
      expect(jev.calls().length).toBe(40);
    })
  );
});
