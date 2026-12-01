import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  ambientFeedback,
  ambientReceipt,
  chatActivityDone,
  chatLater,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { OwedMark } from "@avazal/schema/assistant/owed";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, DateTime, Effect } from "effect";
import { owedTestLayer } from "../assistant/owed-test-layer";
import { A, B, ENG, world } from "../assistant/owed-world";

const marksAt = (now: number): readonly OwedMark[] => [
  { mark: "done" },
  { mark: "not_mine" },
  { mark: "not_ask" },
  { mark: "snoozed", until: DateTime.unsafeMake(now + 60_000) },
];

const footprint = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const count = (rows: Promise<readonly unknown[]>) =>
      Effect.promise(() => rows).pipe(Effect.map((found) => found.length));
    return {
      feedback: yield* count(
        db
          .select()
          .from(ambientFeedback)
          .where(eq(ambientFeedback.organizationId, organizationId))
      ),
      done: yield* count(
        db
          .select()
          .from(chatActivityDone)
          .where(eq(chatActivityDone.organizationId, organizationId))
      ),
      later: yield* count(
        db
          .select()
          .from(chatLater)
          .where(eq(chatLater.organizationId, organizationId))
      ),
      receipts: yield* count(
        db
          .select()
          .from(ambientReceipt)
          .where(eq(ambientReceipt.organizationId, organizationId))
      ),
    };
  });

const NOTHING = { feedback: 0, done: 0, later: 0, receipts: 0 };

const unmarked = (ref: MessageRef, withheld: string) => ({
  ...ref,
  id: `${ref.id}${withheld}`,
});

it.live(owedTestLayer(5), 60_000)("owed cross-org", (it) => {
  it.effect(
    "AK-15: asks_update mark with another org's MessageRef is OwedNotFound and writes nothing in either org",
    () =>
      Effect.gen(function* () {
        const ours = yield* world("ak15-ours");
        const theirs = yield* world("ak15-theirs");
        const stolen = yield* theirs.ask(ENG, B, "their private escalation", {
          mention: A,
        });
        const now = yield* Clock.currentTimeMillis;
        const marks = marksAt(now);

        const errors = yield* Effect.forEach(marks, (mark) =>
          Effect.flip(ours.owed.mark(ours.a, stolen.ref, mark))
        );

        expect(errors.map(({ _tag }) => _tag)).toEqual(
          marks.map(() => "OwedNotFound")
        );
        expect(errors.map(({ message }) => message).join(" ")).not.toContain(
          "escalation"
        );
        expect(yield* footprint(ours.a.organizationId)).toEqual(NOTHING);
        expect(yield* footprint(theirs.a.organizationId)).toEqual(NOTHING);
        expect(yield* theirs.ids(theirs.a)).toEqual([stolen.ref.id]);
        expect(yield* ours.ids(ours.a)).toEqual([]);
      })
  );

  it.effect(
    "AK-15: the same marks on the owning org's own ask succeed and write, so the refusal above is not vacuous",
    () =>
      Effect.gen(function* () {
        const ours = yield* world("ak15-control");
        const now = yield* Clock.currentTimeMillis;
        const written = yield* Effect.forEach(marksAt(now), (mark) =>
          Effect.gen(function* () {
            const own = yield* ours.ask(ENG, B, `own ask ${mark.mark}`, {
              mention: A,
            });
            yield* ours.owed.mark(ours.a, own.ref, mark);
          })
        );

        expect(written).toHaveLength(4);
        const rows = yield* footprint(ours.a.organizationId);
        expect(rows.feedback).toBe(2);
        expect(rows.done).toBe(1);
        expect(rows.later + rows.receipts).toBeGreaterThan(0);
      })
  );

  it.effect(
    "AK-15: forged and truncated message ids under the viewer's own or another org's conversation are OwedNotFound",
    () =>
      Effect.gen(function* () {
        const ours = yield* world("ak15-forged");
        const theirs = yield* world("ak15-forgery-other");
        const own = yield* ours.ask(ENG, B, "own ask", { mention: A });
        const stolen = yield* theirs.ask(ENG, B, "their ask", { mention: A });
        const now = yield* Clock.currentTimeMillis;
        const refs: readonly MessageRef[] = [
          unmarked(own.ref, "9"),
          unmarked(stolen.ref, "9"),
          { ...own.ref, id: "" },
          { ...own.ref, id: "' OR 1=1 --" },
          { ...stolen.ref, id: own.ref.id },
          { ...own.ref, conversationId: stolen.ref.conversationId },
          { ...own.ref, conversationId: "chcv_does_not_exist" },
          { ...own.ref, conversationId: "" },
        ];

        const errors = yield* Effect.forEach(
          refs.flatMap((ref) =>
            marksAt(now).map((mark) => [ref, mark] as const)
          ),
          ([ref, mark]) => Effect.flip(ours.owed.mark(ours.a, ref, mark))
        );

        expect(new Set(errors.map(({ _tag }) => _tag))).toEqual(
          new Set(["OwedNotFound"])
        );
        expect(errors).toHaveLength(refs.length * 4);
        expect(yield* footprint(ours.a.organizationId)).toEqual(NOTHING);
        expect(yield* footprint(theirs.a.organizationId)).toEqual(NOTHING);
      })
  );
});
