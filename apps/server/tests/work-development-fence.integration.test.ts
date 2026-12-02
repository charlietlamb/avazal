import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  githubInstallation,
  member,
  organization,
  user,
  workItem,
} from "@avazal/db/schema";
import { toConversationId } from "@avazal/schema/chat/ids";
import { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq, sql } from "drizzle-orm";
import { Effect, Fiber } from "effect";
import { lockCompletionItem } from "../src/routes/work-completion-store";
import { lockExactDevelopmentTarget } from "../src/routes/work-development-exact-target";
import { workDevelopmentStore } from "../src/routes/work-development-store";
import { githubReconciliationStore } from "../src/worker/github-reconciliation-store";

const at = new Date("2026-01-02T00:00:00.000Z");
const after = new Date("2026-01-02T00:00:01.000Z");
const pullUrl = "https://github.com/test/project/pull/7";
const pull = {
  id: "700",
  number: 7,
  url: pullUrl,
  base: "main",
  head: "topic",
  headRepositoryId: "77",
  headSha: "head",
  state: "merged",
  mergedAt: at.toISOString(),
  mergeSha: "merge",
} as const;
const branch = {
  kind: "branch",
  repository: "test/project",
  url: "https://github.com/test/project/tree/topic",
  branch: "topic",
  branchesDeleted: false,
  pulls: [pull],
  selectedPullId: null,
} satisfies Omit<WorkDevelopment, "version">;
const exact = {
  ...branch,
  kind: "pull",
  url: pullUrl,
} satisfies Omit<WorkDevelopment, "version">;

const fixture = (suffix: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const organizationId = `fence-org-${suffix}`;
    const installationId = `fence-install-${suffix}`;
    const actorUserId = `fence-user-${suffix}`;
    const membershipId = `fence-member-${suffix}`;
    const membershipRole = "owner";
    const grant = {
      id: installationId,
      organizationId,
      githubOwnerId: "1",
      repositoryIds: ["77", "78"],
      boundAt: at,
    };
    const itemIds = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.insert(organization).values({
          id: organizationId,
          name: organizationId,
          slug: organizationId,
          createdAt: at,
        });
        await tx.insert(user).values({
          id: actorUserId,
          name: actorUserId,
          email: `${actorUserId}@example.invalid`,
          emailVerified: true,
          createdAt: at,
          updatedAt: at,
        });
        await tx.insert(member).values({
          id: membershipId,
          organizationId,
          userId: actorUserId,
          role: membershipRole,
          createdAt: at,
        });
        await tx.insert(githubInstallation).values(grant);
        return tx
          .insert(workItem)
          .values(
            ["one", "two"].map((sourceRowId) => ({
              organizationId,
              sourceProvider: "slack",
              sourceWorkspaceId: "test-workspace",
              sourceListId: "list",
              sourceRowId,
            }))
          )
          .returning({ id: workItem.id });
      })
    );
    const [first, second] = itemIds;
    if (!(first && second)) {
      return yield* Effect.dieMessage("Missing work items");
    }
    const base = {
      organizationId,
      installationId,
      repositoryId: "77",
      conversationId: toConversationId("chcv_fence_test"),
      linkedByUserId: actorUserId,
      observedAt: at,
    };
    const manual = { ...base, workItemId: WorkItemId.make(first.id) };
    const candidate = {
      ...base,
      workItemId: WorkItemId.make(second.id),
      expectedRevision: 0,
      actorUserId,
      membershipId,
      membershipRole,
      grantOwnerId: grant.githubOwnerId,
      grantBoundAtMs: at.getTime(),
      pullRequestId: pull.id,
    };
    return {
      db,
      store: workDevelopmentStore(db),
      manual,
      candidate,
      check: (target = candidate) =>
        Effect.promise(() =>
          db.transaction((tx) => lockExactDevelopmentTarget(tx, target))
        ),
    };
  });

const blockedBy = (db: typeof Database.Service, pid: number) =>
  Effect.promise(() =>
    db.execute<{ pid: number }>(
      sql`select pid from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))`
    )
  ).pipe(
    Effect.flatMap(({ rows: [waiter] }) =>
      waiter
        ? Effect.succeed(waiter.pid)
        : Effect.fail("No blocked transaction")
    ),
    Effect.retry({ times: 1000 })
  );

it.live(TestDatabase)("canonical Development writer fence", (it) => {
  it.effect(
    "preserves manual branches and recognizes merged exact and selected links by immutable repo and PR ID",
    () =>
      Effect.gen(function* () {
        const f = yield* fixture("manual");
        expect(yield* f.store.link(f.manual, branch, null)).not.toBeNull();
        expect(yield* f.check()).toBe("available");
        expect(
          yield* f.check({ ...f.candidate, workItemId: f.manual.workItemId })
        ).toBe("blocked");
        const row = yield* f.store.read(
          f.manual.organizationId,
          f.manual.workItemId
        );
        if (!row) {
          return yield* Effect.dieMessage("Missing branch");
        }
        const reconcile = githubReconciliationStore(f.db);
        expect(
          yield* reconcile.publish(
            row,
            { ...branch, selectedPullId: pull.id, version: 1 },
            after
          )
        ).toHaveLength(1);
        expect(yield* f.check()).toBe("already-linked");
        expect(yield* f.check({ ...f.candidate, repositoryId: "78" })).toBe(
          "available"
        );
        expect(
          yield* f.store.link({ ...f.manual, observedAt: after }, exact, 1)
        ).not.toBeNull();
        expect(yield* f.check()).toBe("already-linked");
        expect(
          yield* f.store.unlink(f.manual.organizationId, f.manual.workItemId, 2)
        ).toBe(true);
        expect(yield* f.check()).toBe("available");
        expect(
          yield* f.check({ ...f.candidate, workItemId: f.manual.workItemId })
        ).toBe("stale");
      })
  );

  it.effect(
    "rejects revoked and rebound installation evidence and archived targets",
    () =>
      Effect.gen(function* () {
        const f = yield* fixture("stale");
        const grant = eq(githubInstallation.id, f.candidate.installationId);
        yield* Effect.promise(() =>
          f.db
            .update(githubInstallation)
            .set({ repositoryIds: ["78"] })
            .where(grant)
        );
        expect(yield* f.check()).toBe("stale");
        yield* Effect.promise(() =>
          f.db
            .update(githubInstallation)
            .set({ repositoryIds: ["77"], boundAt: after })
            .where(grant)
        );
        expect(yield* f.check()).toBe("stale");
        const fresh = { ...f.candidate, grantBoundAtMs: after.getTime() };
        expect(yield* f.check(fresh)).toBe("available");
        const membership = eq(member.id, fresh.membershipId);
        yield* Effect.promise(() =>
          f.db.update(member).set({ role: "member" }).where(membership)
        );
        expect(yield* f.check(fresh)).toBe("stale");
        yield* Effect.promise(() =>
          f.db
            .update(member)
            .set({ role: fresh.membershipRole })
            .where(membership)
        );
        yield* Effect.promise(() =>
          f.db
            .update(workItem)
            .set({ archivedAt: after })
            .where(eq(workItem.id, fresh.workItemId))
        );
        expect(yield* f.check(fresh)).toBe("stale");
        expect(
          yield* f.store.read(fresh.organizationId, fresh.workItemId)
        ).toBeUndefined();
      })
  );

  it.effect(
    "waits for a concurrent installation rebind and rejects the old evidence",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture("rebind");
          const ready = Promise.withResolvers<number>();
          const release = Promise.withResolvers<void>();
          const rebind = yield* Effect.forkScoped(
            Effect.promise(() =>
              f.db.transaction(async (tx) => {
                await tx
                  .update(githubInstallation)
                  .set({ boundAt: after })
                  .where(eq(githubInstallation.id, f.candidate.installationId));
                const { rows } = await tx.execute<{ pid: number }>(
                  sql`select pg_backend_pid() as pid`
                );
                const [backend] = rows;
                if (!backend) {
                  throw new Error("Missing grant lock holder");
                }
                ready.resolve(backend.pid);
                await release.promise;
              })
            )
          );
          yield* Effect.gen(function* () {
            const pid = yield* Effect.promise(() => ready.promise);
            const exactCheck = yield* Effect.forkScoped(f.check());
            yield* blockedBy(f.db, pid);
            release.resolve();
            yield* Fiber.join(rebind);
            expect(yield* Fiber.join(exactCheck)).toBe("stale");
          }).pipe(Effect.ensuring(Effect.sync(() => release.resolve())));
        })
      )
  );

  it.effect(
    "waits on a manual cross-item writer and observes its commit before deciding",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const f = yield* fixture("concurrent");
          const held = Promise.withResolvers<number>();
          const release = Promise.withResolvers<void>();
          const completion = yield* Effect.forkScoped(
            Effect.promise(() =>
              f.db.transaction(async (tx) => {
                await lockCompletionItem(tx, f.manual);
                const { rows } = await tx.execute<{ pid: number }>(
                  sql`select pg_backend_pid() as pid`
                );
                const [backend] = rows;
                if (!backend) {
                  throw new Error("Missing completion lock holder");
                }
                held.resolve(backend.pid);
                await release.promise;
              })
            )
          );
          yield* Effect.gen(function* () {
            const pid = yield* Effect.promise(() => held.promise);
            const manual = yield* Effect.forkScoped(
              f.store.link(f.manual, exact, null)
            );
            const manualPid = yield* blockedBy(f.db, pid);
            const exactCheck = yield* Effect.forkScoped(f.check());
            yield* blockedBy(f.db, manualPid);
            release.resolve();
            yield* Fiber.join(completion);
            expect(yield* Fiber.join(manual)).not.toBeNull();
            expect(yield* Fiber.join(exactCheck)).toBe("already-linked");
          }).pipe(Effect.ensuring(Effect.sync(() => release.resolve())));
        })
      )
  );
});
