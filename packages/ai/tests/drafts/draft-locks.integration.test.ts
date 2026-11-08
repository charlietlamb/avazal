import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import { ReadyMessagesNoop } from "@avazal/mail/ports/ready-messages";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { it } from "@avazal/testing/effect-test";
import { Array as Arr, Effect } from "effect";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { drainAiJobs } from "../pipeline/ai-jobs";
import { model, pipelineHarness } from "../pipeline/pipeline-harness";
import {
  classifyAndDraft,
  draftOf,
  type SeededThread,
  seedKnownThread,
} from "./draft-seed";

const ROUNDS = 12;

const insertOutbox = (seeded: SeededThread, id: OutboxId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(mailOutbox).values({
        id,
        organizationId: seeded.session.organizationId,
        userId: seeded.session.userId,
        accountId: seeded.accountId,
        source: "draft",
        sourceId: id,
        message: new Uint8Array([0]),
        messageId: `<${id}@example.com>`,
        status: "scheduled",
        sendAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    )
  );

it.live(pipelineHarness(ReadyMessagesNoop), 90_000)(
  "DraftStore locks",
  (it) => {
    it.effect(
      "status writes and outbox releases on one draft run side by side without deadlocking",
      () =>
        Effect.gen(function* () {
          model.reset();
          yield* drainAiJobs;
          const seeded = yield* seedKnownThread("locks");
          yield* classifyAndDraft(seeded.accountId, "mmsg_locks-m1");
          const draft = yield* draftOf(seeded);
          if (draft?.status._tag !== "Ready") {
            return yield* Effect.die("expected a Ready draft");
          }
          const store = yield* DraftStore;
          const staleStatus = {
            _tag: "Stale" as const,
            draft: draft.status.draft,
            before: {
              messageId: draft.messageId,
              from: "Maya",
              at: new Date(),
            },
          };
          const outboxId = OutboxId.make("mout_locks");
          yield* insertOutbox(seeded, outboxId);

          const outcomes = yield* Effect.forEach(Arr.range(1, ROUNDS), () =>
            Effect.gen(function* () {
              const now = new Date();
              const attached = yield* store.attachOutbox({
                accountId: draft.accountId,
                attachments: [],
                body: "Signed and attached.",
                edited: true,
                id: draft.id,
                messageId: draft.messageId,
                outboxId,
                recipients: draft.recipients ?? { to: [], cc: [] },
              });
              const [written] = yield* Effect.all(
                [
                  store.writeStatus({
                    draft,
                    now,
                    status: staleStatus,
                  }),
                  store.releaseOutbox({
                    accountId: draft.accountId,
                    id: draft.id,
                    now,
                    outboxId,
                  }),
                ],
                { concurrency: "unbounded" }
              );
              const kept = yield* store.writeStatus({
                draft,
                now,
                status: draft.status,
              });
              return attached && written && kept;
            })
          );

          expect(outcomes).toEqual(Arr.replicate(true, ROUNDS));
          expect((yield* draftOf(seeded))?.status._tag).toBe("Ready");
        })
    );
  }
);
