import { expect } from "bun:test";
import { AmbientLabels } from "@avazal/ambient/services/labels";
import { Database } from "@avazal/db/client";
import { ambientLabel, chatMessage } from "@avazal/db/schema";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, Duration, Effect, TestClock, TestContext } from "effect";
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
const DEPLOY_FAILED = "Deploy failed on main: migration 0042 timed out";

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

const storedLabels = (conversationId: ConversationId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(ambientLabel)
        .where(eq(ambientLabel.conversationId, conversationId))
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
    "R5: a model that keeps failing writes a fallback label that matches only rules judging nothing",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-fail");
        const everything = yield* addTrigger(admin, [
          { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
        ]);
        yield* addTrigger(admin, [
          { fieldId: "where", op: { _tag: "Is", values: [conversationId] } },
          { fieldId: "about", op: { _tag: "Contains", text: "checkout" } },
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
          [{ id: everything.id, name: everything.name }],
        ]);
        expect((yield* takeMatches).map(({ trigger }) => trigger.id)).toEqual([
          everything.id,
        ]);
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
          app: { id: "A0BOT" },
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

  it.effect("JV-01: an edit relabels once per distinct text", () =>
    Effect.gen(function* () {
      yield* reset;
      const { admin, conversationId, post } = yield* workspace("amb-edit");
      const id = yield* post("6.000100", LUNCH);
      const run = classify(admin.organizationId, conversationId, id);
      expect(yield* run).toBe("labelled");
      yield* post("6.000100", CHECKOUT, { editedAt: new Date() });
      expect(yield* run).toBe("labelled");
      expect(yield* run).toBe("unchanged");
      yield* post("6.000100", CHECKOUT, {
        editedAt: new Date(Date.now() + 1000),
      });
      expect(yield* run).toBe("unchanged");
      yield* post("6.000100", LUNCH, { editedAt: new Date(Date.now() + 2000) });
      expect(yield* run).toBe("labelled");
      expect(jev.calls().length).toBe(3);
      expect(
        (yield* storedLabels(conversationId)).map((row) => [
          row.messageId,
          row.type,
        ])
      ).toEqual([[id, "question"]]);
    })
  );

  it.effect("JV-02: an edit after 15 minutes never relabels", () =>
    Effect.gen(function* () {
      yield* reset;
      const { admin, conversationId, post } = yield* workspace("amb-late");
      const sentAt = new Date(Date.now() - Duration.toMillis("10 minutes"));
      const id = yield* post("7.000100", LUNCH, { sentAt });
      const run = classify(admin.organizationId, conversationId, id);
      expect(yield* run).toBe("labelled");
      yield* post("7.000100", CHECKOUT, { sentAt, editedAt: new Date() });
      const later = yield* TestClock.setTime(
        Date.now() + Duration.toMillis("6 minutes")
      ).pipe(Effect.zipRight(run), Effect.provide(TestContext.TestContext));
      expect(later).toBe("skipped");
      expect(jev.calls().length).toBe(1);
      expect(
        (yield* storedLabels(conversationId)).map(({ type }) => type)
      ).toEqual(["question"]);
    })
  );

  it.effect(
    "SR-03: an edit's job that runs before the original's labels once",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-order");
        yield* post("8.000100", LUNCH);
        const id = yield* post("8.000100", CHECKOUT, { editedAt: new Date() });
        const run = classify(admin.organizationId, conversationId, id);
        expect(yield* run).toBe("labelled");
        expect(yield* run).toBe("unchanged");
        expect(jev.calls().length).toBe(1);
        expect(
          (yield* storedLabels(conversationId)).map(({ type }) => type)
        ).toEqual(["bug"]);
      })
  );

  it.effect(
    "JV-05: an edit of an old-policy label carries the new version",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-policy");
        const id = yield* post("9.000100", LUNCH);
        const run = classify(admin.organizationId, conversationId, id);
        expect(yield* run).toBe("labelled");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(ambientLabel)
            .set({ policyVersion: 1, textHmac: null })
            .where(eq(ambientLabel.conversationId, conversationId))
        );
        yield* post("9.000100", CHECKOUT, { editedAt: new Date() });
        expect(yield* run).toBe("labelled");
        const [row] = yield* storedLabels(conversationId);
        expect([row?.type, row?.policyVersion]).toEqual([
          "bug",
          DEFAULT_AMBIENT_POLICY.version,
        ]);
        expect(DEFAULT_AMBIENT_POLICY.version).toBeGreaterThan(1);
        expect(row?.answers).toMatchObject({
          messageType: { bug: 0.92 },
          about: {},
        });
      })
  );

  it.effect(
    "a bot's message is judged and fires a rule about it, Avazal's own never is",
    () =>
      Effect.gen(function* () {
        yield* reset;
        scriptJev({ [DEPLOY_FAILED]: { about_1: 0.95 } });
        const { admin, conversationId, post } = yield* workspace(
          "amb-bot",
          "A0AVAZAL"
        );
        const trigger = yield* addTrigger(admin, [
          { fieldId: "from", op: { _tag: "Is", values: ["member:U0DEPLOY"] } },
          { fieldId: "about", op: { _tag: "Contains", text: "deploy failed" } },
        ]);
        const bot = yield* post("10.000100", DEPLOY_FAILED, {
          app: { id: "A0DEPLOY", memberId: "U0DEPLOY" },
        });
        const own = yield* post("10.000200", DEPLOY_FAILED, {
          app: { id: "A0AVAZAL", memberId: "U0DEPLOY" },
        });
        yield* classify(admin.organizationId, conversationId, bot);
        yield* classify(admin.organizationId, conversationId, own);
        expect(jev.calls().length).toBe(1);
        expect(
          (yield* takeMatches).map(({ trigger: { id }, messageId }) => [
            id,
            messageId,
          ])
        ).toEqual([[trigger.id, bot]]);
      })
  );

  it.effect("every topic rule a message reaches is judged in one call", () =>
    Effect.gen(function* () {
      yield* reset;
      const topics = ["refunds", "checkout", "billing", "invoices", "tax"];
      scriptJev({
        [CHECKOUT]: Object.fromEntries(
          topics.map((_, index) => [`about_${index + 1}`, 0.95])
        ),
      });
      const { admin, conversationId, post } = yield* workspace("amb-topics");
      const triggers = yield* Effect.forEach(topics, (text) =>
        addTrigger(admin, [
          { fieldId: "about", op: { _tag: "Contains", text } },
        ])
      );
      const bug = yield* post("11.000100", CHECKOUT);
      yield* classify(admin.organizationId, conversationId, bug);
      expect(jev.calls().length).toBe(1);
      expect(
        questionKeys()[0]?.filter((key) => key.startsWith("about_"))
      ).toHaveLength(topics.length);
      expect(
        (yield* takeMatches).map(({ trigger: { id } }) => id).toSorted()
      ).toEqual(triggers.map(({ id }) => id).toSorted());
    })
  );

  it.effect(
    "a keyword at the end of a long message still reaches the model",
    () =>
      Effect.gen(function* () {
        yield* reset;
        const { admin, conversationId, post } = yield* workspace("amb-long");
        const long = `${"Status notes for the week. ".repeat(400)}Refund the duplicate charge.`;
        const id = yield* post("12.000100", long);
        yield* classify(admin.organizationId, conversationId, id);
        const [call] = jev.calls();
        const { message } = call?.state as { message: { text: string } };
        expect(message.text.length).toBeLessThanOrEqual(4000);
        expect(message.text).toStartWith("Status notes for the week.");
        expect(message.text).toEndWith("Refund the duplicate charge.");
      })
  );
});
