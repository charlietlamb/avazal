import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { ambientFeedback } from "@avazal/db/schema";
import type { OwedMark } from "@avazal/schema/assistant/owed";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import {
  Clock,
  DateTime,
  Effect,
  Option,
  TestClock,
  TestContext,
} from "effect";
import { messageObject } from "../../src/domain/links/message-object";
import { LinkStore } from "../../src/repositories/link-store";
import { owedTestLayer } from "./owed-test-layer";
import {
  A,
  A_ELSEWHERE,
  ACME,
  B,
  BOT,
  COLLEAGUE_ELSEWHERE,
  CUSTOMER,
  DM_B,
  DM_BOT,
  ELSEWHERE,
  ENG,
  NOW,
  PARTNER,
  PRIVATE,
  world,
} from "./owed-world";

const DONE = { mark: "done" } as const;

it.live(owedTestLayer(3), 60_000)("owed", (it) => {
  it.effect(
    "one channel, two members: each sees the ask addressed to them",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-two");
        const toA = yield* w.ask(ENG, B, "can you review the deploy?", {
          mention: A,
        });
        const toB = yield* w.ask(ENG, A, "can you check the logs?", {
          mention: B,
        });
        expect(yield* w.ids(w.a)).toEqual([toA.ref.id]);
        expect(yield* w.ids(w.b)).toEqual([toB.ref.id]);
      })
  );

  it.effect(
    "OW-07: the viewer's own ask in a thread they follow is never owed to them",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-07");
        const root = yield* w.say(ENG, B, "release thread");
        yield* w.follow(ENG, A, root.external);
        yield* w.follow(ENG, B, root.external);
        const own = yield* w.ask(ENG, A, "can someone check this?", {
          thread: root.external,
        });
        expect(yield* w.ids(w.a)).toEqual([]);
        expect(yield* w.ids(w.b)).toEqual([own.ref.id]);
      })
  );

  it.effect(
    "OW-08: an ask authored from the viewer's second workspace is excluded",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-08");
        const root = yield* w.say(ELSEWHERE, COLLEAGUE_ELSEWHERE, "thread");
        yield* w.follow(ELSEWHERE, A_ELSEWHERE, root.external);
        yield* w.ask(ELSEWHERE, A_ELSEWHERE, "can someone look?", {
          thread: root.external,
        });
        const theirs = yield* w.ask(
          ELSEWHERE,
          COLLEAGUE_ELSEWHERE,
          "and you?",
          {
            thread: root.external,
          }
        );
        expect(yield* w.ids(w.a)).toEqual([theirs.ref.id]);
      })
  );

  it.effect(
    "OW-09: the viewer replied after the ask, then edited the reply: stays cleared",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-09");
        yield* w.ask(DM_B, B, "can you send the invoice?");
        const reply = yield* w.say(DM_B, A, "sent");
        expect(yield* w.ids(w.a)).toEqual([]);
        yield* w.say(DM_B, A, "sent, see inbox", { edited: reply });
        expect(yield* w.ids(w.a)).toEqual([]);
      })
  );

  it.effect(
    "OW-10: a reply from the viewer before the ask doesn't clear it",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-10");
        const root = yield* w.say(ENG, B, "deploy thread");
        yield* w.follow(ENG, A, root.external);
        yield* w.say(ENG, A, "on it", { thread: root.external });
        const later = yield* w.ask(ENG, B, "can you also roll back?", {
          thread: root.external,
        });
        expect(yield* w.ids(w.a)).toEqual([later.ref.id]);
      })
  );

  it.effect(
    "an item carries its conversation kind, Slack permalink and the customer's workspace",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-item");
        const fromCustomer = yield* w.ask(ACME, CUSTOMER, "can you send it?");
        const fromTeammate = yield* w.ask(DM_B, B, "can you review?");
        const elsewhere = yield* w.ask(ELSEWHERE, COLLEAGUE_ELSEWHERE, "and?", {
          mention: A_ELSEWHERE,
        });
        const items = new Map(
          (yield* w.everything(w.a)).map((item) => [item.ref.id, item])
        );
        const customer = items.get(fromCustomer.ref.id);
        expect(customer?.conversationKind).toBe("channel");
        expect(customer?.permalink).toBe(
          `https://ow-item.slack.com/archives/${ACME}/p${fromCustomer.ref.id.replace(".", "")}`
        );
        expect(customer?.author.workspace).toBe("Acme Corp");
        const teammate = items.get(fromTeammate.ref.id);
        expect(teammate?.conversationKind).toBe("dm");
        expect(teammate?.author.workspace).toBeUndefined();
        expect(items.has(elsewhere.ref.id)).toBe(true);
        expect(items.get(elsewhere.ref.id)?.permalink).toBeUndefined();
      })
  );

  it.effect(
    "OW-11: a teammate's reply to a customer clears it for the whole team",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-11");
        const asked = yield* w.ask(ACME, CUSTOMER, "can you fix our export?");
        expect(yield* w.ids(w.a)).toEqual([asked.ref.id]);
        yield* w.say(ACME, B, "looking now", { thread: asked.external });
        expect(yield* w.ids(w.a)).toEqual([]);
        expect(yield* w.ids(w.b)).toEqual([]);
      })
  );

  it.effect(
    "OW-12: a reply from the customer's own teammate leaves it owed",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-12");
        const asked = yield* w.ask(ACME, CUSTOMER, "can you fix our export?");
        yield* w.say(ACME, PARTNER, "+1 from us", { thread: asked.external });
        expect(yield* w.ids(w.a)).toEqual([asked.ref.id]);
      })
  );

  it.effect(
    "OW-13/OW-14: an answers link clears the ask, and undoing it brings it back",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-13");
        const links = yield* LinkStore;
        const asked = yield* w.ask(DM_B, B, "can you merge the fix?");
        const answer = yield* w.say(ENG, A, "merged");
        const link = yield* links.add(
          {
            organizationId: w.a.organizationId,
            from: messageObject(answer.ref),
            to: messageObject(asked.ref),
            kind: "answers",
            basis: "model",
            by: null,
          },
          new Date(NOW)
        );
        expect(yield* w.ids(w.a)).toEqual([]);
        yield* links.undo(
          w.a.organizationId,
          link.id,
          w.a.userId,
          new Date(NOW)
        );
        expect(yield* w.ids(w.a)).toEqual([asked.ref.id]);
      })
  );

  it.effect("OW-15: an ask claimed by B leaves A's Yours", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-15");
      const asked = yield* w.ask(DM_B, B, "can you ship the patch?");
      yield* w.claim(asked, w.b);
      expect(yield* w.ids(w.a)).toEqual([]);
    })
  );

  it.effect("OW-16: a claimed customer ask is owed only to the claimer", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-16");
      const asked = yield* w.ask(ACME, CUSTOMER, "can you fix our export?");
      yield* w.claim(asked, w.b);
      const [forB] = yield* w.everything(w.b);
      expect(forB?.group).toBe("yours");
      const [forA] = yield* w.everything(w.a);
      expect(forA?.group).toBe("customers");
      expect(forA?.claimedBy?.memberId).toBe(w.b.memberId);
      expect(yield* w.owed.counts(w.a)).toEqual({
        yours: 0,
        customers: 0,
        urgent: 0,
      });
      expect((yield* w.owed.counts(w.b)).yours).toBe(1);
    })
  );

  it.effect(
    "OW-17: done is per message, so a new message in the thread keeps it done",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-17");
        const asked = yield* w.ask(ENG, B, "can you rotate the key?", {
          mention: A,
        });
        yield* w.owed.mark(w.a, asked.ref, DONE);
        yield* w.say(ENG, B, "any update?", { thread: asked.external });
        expect(yield* w.ids(w.a)).toEqual([]);
      })
  );

  it.effect("OW-18: a snoozed ask comes back once the snooze is due", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-18");
      const asked = yield* w.ask(DM_B, B, "can you approve the PR?");
      const now = yield* Clock.currentTimeMillis;
      const until = DateTime.unsafeMake(now + 60_000);
      yield* w.owed.mark(w.a, asked.ref, { mark: "snoozed", until });
      expect(yield* w.ids(w.a)).toEqual([]);
      const due = yield* TestClock.setTime(now + 61_000).pipe(
        Effect.zipRight(w.ids(w.a)),
        Effect.provide(TestContext.TestContext)
      );
      expect(due).toEqual([asked.ref.id]);
    })
  );

  it.effect(
    "OW-19: not_mine then not_ask writes both rows and drops the item",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-19");
        const db = yield* Database;
        const asked = yield* w.ask(DM_B, B, "can you sign the form?");
        yield* w.owed.mark(w.a, asked.ref, { mark: "not_mine" });
        yield* w.owed.mark(w.a, asked.ref, { mark: "not_ask" });
        const rows = yield* Effect.promise(() =>
          db
            .select({ kind: ambientFeedback.kind })
            .from(ambientFeedback)
            .where(
              and(
                eq(ambientFeedback.organizationId, w.a.organizationId),
                eq(ambientFeedback.messageId, asked.ref.id)
              )
            )
        );
        expect(rows.map(({ kind }) => kind).sort()).toEqual([
          "not_ask",
          "not_mine",
        ]);
        expect(yield* w.ids(w.a)).toEqual([]);
      })
  );

  it.effect("OW-20: a label 15 days old is outside the 14-day window", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-20");
      yield* w.ask(DM_B, B, "old ask", { ageDays: 15 });
      const recent = yield* w.ask(DM_B, B, "recent ask", { ageDays: 13 });
      expect(yield* w.ids(w.a)).toEqual([recent.ref.id]);
    })
  );

  it.effect(
    "OW-22: cursor paging while new labels arrive has no duplicates or skips",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-22");
        const asked = yield* Effect.forEach(
          ["one", "two", "three", "four", "five", "six", "seven"],
          (text) => w.ask(DM_B, B, `can you do ${text}?`)
        );
        const first = yield* w.owed.page(w.a, {});
        yield* w.ask(DM_B, B, "can you do a late one?");
        const rest = yield* Option.match(Option.fromNullable(first.next), {
          onNone: () => Effect.succeed([]),
          onSome: (cursor) =>
            Effect.map(w.owed.page(w.a, { cursor }), (page) => page.items),
        });
        const seen = [...first.items, ...rest].map((item) => item.ref.id);
        expect(new Set(seen).size).toBe(seen.length);
        const everyAsk = asked.map((said) => said.ref.id).reverse();
        expect(seen).toEqual(everyAsk.slice(0, seen.length));
        const all = yield* w.ids(w.a);
        expect(new Set(all).size).toBe(all.length);
        expect(all.slice(1)).toEqual(everyAsk);
      })
  );

  it.effect("OW-23: when the viewer leaves the channel its asks leave", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-23");
      const asked = yield* w.ask(ENG, B, "can you check?", { mention: A });
      expect(yield* w.ids(w.a)).toEqual([asked.ref.id]);
      yield* w.leave(ENG, A);
      expect(yield* w.ids(w.a)).toEqual([]);
    })
  );

  it.effect("OW-24: a bot's message in a DM is never owed", () =>
    Effect.gen(function* () {
      const w = yield* world("ow-24");
      yield* w.ask(DM_BOT, BOT, "build failed, can you retry?", {
        asksActionP: null,
        type: "bug",
      });
      expect(yield* w.ids(w.a)).toEqual([]);
    })
  );

  it.effect(
    "OW-25: every mark on a message the viewer can't see is OwedNotFound",
    () =>
      Effect.gen(function* () {
        const w = yield* world("ow-25");
        const db = yield* Database;
        const hidden = yield* w.ask(PRIVATE, B, "secret ask");
        const left = yield* w.ask(ENG, B, "can you check?", { mention: A });
        yield* w.leave(ENG, A);
        const now = yield* Clock.currentTimeMillis;
        const marks: readonly OwedMark[] = [
          DONE,
          { mark: "not_mine" },
          { mark: "not_ask" },
          { mark: "snoozed", until: DateTime.unsafeMake(now + 60_000) },
        ];
        const errors = yield* Effect.forEach(
          marks.flatMap((owedMark) =>
            [hidden, left].map((said) => w.owed.mark(w.a, said.ref, owedMark))
          ),
          Effect.flip
        );
        expect(errors.map((error) => error._tag)).toEqual(
          marks.flatMap(() => ["OwedNotFound", "OwedNotFound"])
        );
        expect(errors.map((error) => error.message).join(" ")).not.toContain(
          "secret"
        );
        const rows = yield* Effect.promise(() =>
          db
            .select({ kind: ambientFeedback.kind })
            .from(ambientFeedback)
            .where(eq(ambientFeedback.organizationId, w.a.organizationId))
        );
        expect(rows).toEqual([]);
      })
  );
});
