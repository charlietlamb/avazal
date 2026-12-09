import { expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Cause, Effect, Exit } from "effect";
import { InboxStore } from "../../../src/inbox/inbox-store";
import { execute, rows } from "../../support/test-store";
import { blockedBy } from "../catalogue/blocked";
import { catalogue } from "../catalogue/catalogue";
import {
  customerFollowUpOrder,
  customerPromise,
} from "../catalogue/customer-promises";
import { replies } from "../catalogue/resolve-cues";
import type { Scenario } from "../catalogue/scenario";
import { asPerson } from "../harness/actors";
import { askOf } from "../harness/inbox-view";
import { play } from "../harness/play";
import {
  judgeOffLayer,
  type ScenarioServices,
  scenarioLayer,
} from "../harness/scenario-layer";
import { seen } from "../harness/seen";
import { say } from "../harness/slack-steps";
import { syntheticOrg } from "../harness/synthetic-org";
import { globexAsked, globexShipped } from "../stories/globex";
import { retriesReviewAsked } from "../stories/questions";

const TIMEOUT_MS = 60_000;

const failedExpectation = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) && String(Cause.squash(exit.cause)).includes("expect(");

const stillBlocked = (scenario: Scenario, name: string) =>
  Effect.map(Effect.exit(seen(scenario, name)), (exit) =>
    expect(failedExpectation(exit)).toBe(true)
  );

test("every blocked marker names a catalogue scenario", () => {
  const names = new Set(catalogue.map((scenario) => scenario.name));
  expect(Object.keys(blockedBy).filter((name) => !names.has(name))).toEqual([]);
});

const register =
  (judged: boolean) =>
  (test: {
    readonly effect: (
      name: string,
      body: () => Effect.Effect<unknown, unknown, ScenarioServices>
    ) => void;
  }) => {
    for (const [index, scenario] of catalogue.entries()) {
      if ((scenario.judge === "off") === judged) {
        continue;
      }
      const name = `${judged ? "v" : "off"}${index}`;
      const bug = blockedBy[scenario.name];
      if (bug === undefined) {
        test.effect(scenario.name, () => seen(scenario, name));
      } else {
        test.effect(`${scenario.name} (blocked: ${bug})`, () =>
          stillBlocked(scenario, name)
        );
      }
    }
  };

it.live(scenarioLayer, TIMEOUT_MS)("what each person sees", register(true));

it.live(judgeOffLayer, TIMEOUT_MS)("with the judge off", register(false));

it.live(scenarioLayer, TIMEOUT_MS)("customer follow-up ranking", (test) => {
  test.effect(
    "a customer promise made after Undo ranks ahead of a review",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("follow_up_after_keep");
        const thread = yield* globexAsked(org);
        yield* say(org, replies.asker.who, replies.asker.text, {
          in: "support",
          at: { day: 1, hour: 10 },
          thread,
        });
        yield* org.transport.settle;
        const ask = askOf(org, "charlie", thread.subject);
        yield* Effect.gen(function* () {
          const store = yield* InboxStore;
          const { item } = yield* store.get(ask);
          const cause = item.cause;
          if (cause?._tag !== "resolved" || cause.by !== "withdrawn") {
            return yield* Effect.die(
              "Expected the withdrawal to clear the ask"
            );
          }
          yield* store.mark({ ask, mark: "kept", keptSeq: cause.event.seq });
        }).pipe(asPerson(org.id, "charlie"));

        yield* say(
          org,
          "charlie",
          "I’ll update Globex when the export fix is live. https://linear.app/avazal/issue/ENG-409",
          { in: "support", at: { day: 1, hour: 11 }, thread }
        );
        yield* globexShipped(org);
        const review = yield* retriesReviewAsked(org);
        yield* org.transport.settle;

        yield* Effect.gen(function* () {
          const store = yield* InboxStore;
          const { item } = yield* store.get(ask);
          expect(item).toMatchObject({
            stage: "needsYou",
            shownAs: "tell",
            cause: {
              _tag: "finished",
              event: { type: "github.deployment.success" },
            },
          });
          const first = yield* store.list({ group: "needsYou", limit: 1 });
          expect(first.items.map(({ ask }) => ask)).toEqual([ask]);
          expect(first.nextCursor).not.toBeNull();
          const second = yield* store.list({
            group: "needsYou",
            limit: 1,
            cursor: first.nextCursor ?? "",
          });
          expect(second.items.map(({ ask }) => ask)).toEqual([
            askOf(org, "charlie", review),
          ]);
          expect(second.nextCursor).toBeNull();
        }).pipe(asPerson(org.id, "charlie"));
      })
  );

  test.effect("keeps actionable work first across cursor pages", () =>
    Effect.gen(function* () {
      const { org, roots } = yield* play(
        customerFollowUpOrder,
        "follow_up_order"
      );
      yield* Effect.gen(function* () {
        const store = yield* InboxStore;
        const first = yield* store.list({ group: "needsYou", limit: 1 });
        expect(first.items.map(({ ask }) => ask)).toEqual([
          askOf(org, "charlie", roots.ask as string),
        ]);
        expect(first.nextCursor).not.toBeNull();
        const second = yield* store.list({
          group: "needsYou",
          limit: 1,
          cursor: first.nextCursor ?? "",
        });
        expect(second.items.map(({ ask }) => ask)).toEqual([
          askOf(org, "charlie", roots.review as string),
        ]);
        expect(second.nextCursor).toBeNull();
      }).pipe(asPerson(org.id, "charlie"));
    })
  );
});

it.live(scenarioLayer, TIMEOUT_MS)("an already-advanced ask cursor", (test) => {
  test.effect("keeps legacy asks and marks without retroactive judgments", () =>
    Effect.gen(function* () {
      const { org, roots } = yield* play(
        customerPromise("waiting"),
        "legacy_promise"
      );
      const ask = askOf(org, "charlie", roots.ask as string);
      const askVersions = rows<{
        first_event_id: string;
        last_event_id: string;
      }>(
        sql`select first_event_id, last_event_id from ledger.asks
          where org_id = ${org.id} and id = ${ask} and until_seq is null`
      );
      const before = yield* askVersions;
      expect(before).toHaveLength(1);
      expect(before[0]?.last_event_id).not.toBe(before[0]?.first_event_id);

      const cursor = rows<{ seq: string; epoch: string }>(
        sql`select seq::text, epoch::text from ledger.ask_cursors where org_id = ${org.id}`
      );
      const advanced = yield* cursor;
      expect(advanced).toEqual([{ seq: expect.any(String), epoch: "4" }]);
      expect(Number(advanced[0]?.seq)).toBeGreaterThan(0);
      yield* execute(
        sql`delete from ledger.ask_jobs where org_id = ${org.id}
          and 'promisesCustomerUpdate' = any(questions)`
      );
      yield* execute(
        sql`delete from ledger.ask_labels where org_id = ${org.id}
          and question in ('promisesCustomerUpdate', 'deliversCustomerUpdate')`
      );
      const dismiss = Effect.flatMap(InboxStore, (store) =>
        store.mark({ ask, mark: "not_ask" })
      ).pipe(asPerson(org.id, "charlie"));
      yield* dismiss;
      yield* org.transport.settle;
      expect(yield* cursor).toEqual(advanced);

      const review = yield* retriesReviewAsked(org);
      yield* org.transport.settle;
      expect(Number((yield* cursor)[0]?.seq)).toBeGreaterThan(
        Number(advanced[0]?.seq)
      );
      expect(yield* askVersions).toEqual(before);
      const marks = yield* rows(
        sql`select dismissed from ledger.inbox_marks where org_id = ${org.id}
          and ask_id = ${ask}`
      );
      expect(marks).toEqual([{ dismissed: "not_ask" }]);
      const { items } = yield* Effect.flatMap(InboxStore, (store) =>
        store.list({ group: "needsYou", limit: 10 })
      ).pipe(asPerson(org.id, "charlie"));
      expect(items.map(({ ask: id }) => id)).toEqual([
        askOf(org, "charlie", review),
      ]);
      const labels = yield* rows(
        sql`select event_id from ledger.ask_labels where org_id = ${org.id}
          and question = 'promisesCustomerUpdate'`
      );
      expect(labels).toEqual([]);
    })
  );
});
