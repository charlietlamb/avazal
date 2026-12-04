import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { ambientReceipt } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect, Exit } from "effect";
import { DraftSend } from "../../src/services/assistant/draft-send";
import {
  fakes,
  PR,
  PR_KEY,
  REPLY,
  ShippingTestLive,
  shippingWorld,
} from "../assistant/support/shipping";
import { queue } from "../support/effects-harness";
import { liveScope } from "./integrity-live-scope";

const ROUNDS = 20;
const CLICKS = 5;
const EDITED = "Edited on my other device.";

const shipped = (slug: string) =>
  Effect.gen(function* () {
    const w = yield* shippingWorld(slug, "maya");
    yield* w.ship(PR);
    yield* w.delivered(PR_KEY);
    const draftId = yield* w.draftId(PR_KEY);
    return { ...w, draftId, sender: yield* DraftSend };
  });

const receiptCount = (organizationId: string, stepKeyPrefix: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ stepKey: ambientReceipt.stepKey })
        .from(ambientReceipt)
        .where(eq(ambientReceipt.organizationId, organizationId))
    )
  ).pipe(
    Effect.map(
      (rows) =>
        rows.filter(({ stepKey }) => stepKey.startsWith(stepKeyPrefix)).length
    )
  );

liveScope(ShippingTestLive, 180_000)("sending a drafted reply", (it) => {
  it.effect(
    "RX-10, CC-06: Send clicked five times at the same instant posts once, tells once and updates the DM once, over twenty asks",
    () =>
      Effect.gen(function* () {
        const outcomes = yield* Effect.forEach(Arr.range(1, ROUNDS), (n) =>
          Effect.gen(function* () {
            const w = yield* shipped(`fuzz-send-${n}-${Date.now()}`);
            const results = yield* Effect.all(
              Arr.range(1, CLICKS).map(() =>
                Effect.either(w.sender.send(w.maya, { draftId: w.draftId }))
              ),
              { concurrency: "unbounded" }
            );
            return {
              sent: fakes.sent.map(({ content }) => content),
              told: [...fakes.told],
              dms: fakes.dms.map((dm) => dm.message.text),
              wins: results.filter(({ _tag }) => _tag === "Right").length,
              drafts: (yield* w.threadDrafts(w.maya)).length,
            };
          })
        );
        for (const outcome of outcomes) {
          expect(outcome.sent).toEqual([REPLY]);
          expect(outcome.told).toHaveLength(1);
          expect(outcome.dms).toEqual(["Sent in <#C0EFFECTS>"]);
          expect(outcome.wins).toBe(1);
          expect(outcome.drafts).toBe(0);
        }
      })
  );

  it.effect(
    "RX-10: Send on one device and Send with an edit on another at the same instant post exactly one of the two",
    () =>
      Effect.gen(function* () {
        for (const n of Arr.range(1, ROUNDS)) {
          const w = yield* shipped(`fuzz-send-edit-${n}-${Date.now()}`);
          yield* Effect.all(
            [
              Effect.exit(w.sender.send(w.maya, { draftId: w.draftId })),
              Effect.exit(
                w.sender.send(w.maya, { draftId: w.draftId, body: EDITED })
              ),
            ],
            { concurrency: "unbounded" }
          );
          expect(fakes.sent).toHaveLength(1);
          expect(fakes.told).toHaveLength(1);
          const [only] = fakes.sent;
          expect([REPLY, EDITED]).toContain(only?.content);
        }
      })
  );

  it.effect(
    "CC-06: a rejected send racing a second click leaves the draft once, and the next click posts once",
    () =>
      Effect.gen(function* () {
        const w = yield* shipped("fuzz-send-rejected");
        fakes.rejectSend = "That thread was deleted.";
        yield* Effect.all(
          Arr.range(1, CLICKS).map(() =>
            Effect.exit(w.sender.send(w.maya, { draftId: w.draftId }))
          ),
          { concurrency: "unbounded" }
        );
        expect(fakes.sent).toEqual([]);
        expect(fakes.told).toEqual([]);
        expect(yield* w.threadDrafts(w.maya)).toHaveLength(1);

        fakes.rejectSend = null;
        const [first, second] = yield* Effect.all(
          [
            Effect.exit(w.sender.send(w.maya, { draftId: w.draftId })),
            Effect.exit(w.sender.send(w.maya, { draftId: w.draftId })),
          ],
          { concurrency: "unbounded" }
        );
        expect(
          [first, second].filter((exit) => Exit.isSuccess(exit))
        ).toHaveLength(1);
        expect(fakes.sent.map(({ content }) => content)).toEqual([REPLY]);
        expect(yield* w.threadDrafts(w.maya)).toEqual([]);
      })
  );

  it.effect(
    "QF-05: a draft-ready notice whose enqueue fails surfaces to the merge event, and the retried event drafts nothing twice and queues the one notice",
    () =>
      Effect.gen(function* () {
        const w = yield* shippingWorld("fuzz-ship-queue", "maya");
        queue.crashNext = true;
        const exit = yield* Effect.exit(w.ship(PR));
        expect(Exit.isFailure(exit)).toBe(true);
        expect(fakes.drafted).toBe(1);
        expect(queue.enqueued).toEqual([]);
        expect(yield* receiptCount(w.owner.organizationId, "draft:")).toBe(1);

        yield* w.ship(PR);
        expect(fakes.drafted).toBe(1);
        expect((yield* w.threadDrafts(w.maya)).length).toBe(1);
        expect(
          queue.enqueued.filter(({ job }) => job._tag === "DeliverNotice")
        ).toHaveLength(1);
        expect(yield* receiptCount(w.owner.organizationId, "draft:")).toBe(1);
      })
  );
});
