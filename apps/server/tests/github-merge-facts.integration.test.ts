import { expect } from "bun:test";
import { githubDelivery } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { apiWithoutWorker } from "./api-client";
import { fixture, MERGED_AT, pull, SHA } from "./github-merge-facts-fixture";

it.live(apiWithoutWorker(), 60_000)("GitHub merge facts", (it) => {
  it.effect(
    "recovers a signed fork merge once despite replay and reordered events, and distinguishes base repositories",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const mergedPull = (repositoryId: number) =>
            pull(repositoryId, {
              title: "Fix ENG-12",
              body: "See ENG-12 and DOCS-7",
            });
          const f = yield* fixture(701_001, { pull: mergedPull });
          const first = yield* f.send(77, {
            id: "00000000-0000-4000-8000-000000000077",
            pr: mergedPull(77),
          });
          yield* f.send(77, { id: first, pr: mergedPull(77) });
          expect(yield* f.read).toEqual([]);
          yield* f.worker.recover();
          const delivery = yield* f.inbox(first);
          expect(delivery?.reconciledAt).toBeInstanceOf(Date);
          expect(yield* f.read).toEqual([
            {
              organizationId: f.organizationId,
              installationId: "701001",
              repositoryId: "77",
              pullRequestId: "770",
              pullRequestNumber: 7,
              baseRef: "main",
              mergeSha: SHA,
              mergedAt: new Date(MERGED_AT),
              receivedAt: delivery?.receivedAt,
            },
          ]);
          const opened = yield* f.send(77, {
            action: "opened",
            pr: pull(77, { merged: false, state: "open" }),
          });
          const unmerged = yield* f.send(77, {
            pr: pull(77, { merged: false }),
          });
          yield* f.worker.process(opened);
          yield* f.worker.process(unmerged);
          const duplicate = yield* f.send(77);
          const otherRepository = yield* f.send(78);
          const concurrentDuplicate = yield* f.send(78);
          yield* Effect.all(
            [
              f.worker.process(duplicate),
              f.worker.process(otherRepository),
              f.worker.process(concurrentDuplicate),
            ],
            { concurrency: 3 }
          );
          expect(
            (yield* f.read).map(
              ({ repositoryId, pullRequestId, pullRequestNumber, baseRef }) => [
                repositoryId,
                pullRequestId,
                pullRequestNumber,
                baseRef,
              ]
            )
          ).toEqual([
            ["77", "770", 7, "main"],
            ["78", "780", 7, "release/v2"],
          ]);
          expect(
            f.reads.filter((path) => path.endsWith("/repo-77/pulls/7"))
          ).toHaveLength(1);
          expect(f.reads).not.toContain("/repositories/99");
        })
      )
  );

  it.effect(
    "ignores unmerged closes, unknown installations, unapproved repos, and inconsistent base identity",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture(701_002);
          const ids = yield* Effect.all([
            f.send(77, { pr: pull(77, { merged: false }) }),
            f.send(77, { installationId: 999 }),
            f.send(99),
            f.send(77, { pr: pull(78) }),
          ]);
          yield* Effect.forEach(ids, f.worker.process);
          expect(yield* f.read).toEqual([]);
          expect(f.reads).toEqual([]);
          for (const id of ids) {
            expect((yield* f.inbox(id))?.reconciledAt).toBeInstanceOf(Date);
          }
        })
      )
  );

  it.effect(
    "retries a transient GitHub failure and refuses mismatched or revoked authoritative reads",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const mode: NonNullable<Parameters<typeof fixture>[1]> = {
            status: 503,
          };
          const f = yield* fixture(701_003, mode);
          const retry = yield* f.send(77);
          expect((yield* Effect.either(f.worker.process(retry)))._tag).toBe(
            "Left"
          );
          expect((yield* f.inbox(retry))?.reconciledAt).toBeNull();
          expect(yield* f.read).toEqual([]);
          mode.status = undefined;
          yield* Effect.promise(() =>
            f.db
              .update(githubDelivery)
              .set({ dueAt: new Date(0) })
              .where(eq(githubDelivery.id, retry))
          );
          yield* f.worker.process(retry);
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770"]);
          for (const overrides of [
            { id: 9090 },
            { number: 8 },
            { base: { ...pull(78).base, repo: pull(77).base.repo } },
            { base: { ...pull(78).base, ref: "main" } },
          ]) {
            mode.pull = (id) => pull(id, overrides);
            const mismatch = yield* f.send(78);
            yield* f.worker.process(mismatch);
            expect((yield* f.inbox(mismatch))?.reconciledAt).toBeInstanceOf(
              Date
            );
            expect(
              (yield* f.read).map(({ pullRequestId }) => pullRequestId)
            ).toEqual(["770"]);
          }
          mode.status = 403;
          const revoked = yield* f.send(78);
          yield* f.worker.process(revoked);
          expect((yield* f.inbox(revoked))?.reconciledAt).toBeInstanceOf(Date);
          expect(
            (yield* f.read).map(({ pullRequestId }) => pullRequestId)
          ).toEqual(["770"]);
        })
      )
  );
});
