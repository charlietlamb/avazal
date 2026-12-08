import { expect } from "bun:test";
import { AuthConfigLive } from "@avazal/auth/config";
import { Database } from "@avazal/db/client";
import { agentAsk, agentRun } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { PendingApprovals } from "@avazal/ledger/inbox/pending-approvals";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Clock, ConfigProvider, Effect, Layer } from "effect";
import { LedgerPendingApprovalsLive } from "../../src/adapters/ledger-pending-approvals";

const SITE = "https://workspace.test";
const FixtureLive = LedgerPendingApprovalsLive.pipe(
  Layer.provide(AuthConfigLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([
          ["BETTER_AUTH_SECRET", "test-secret-at-least-32-characters-long"],
          ["SITE_ORIGIN", SITE],
        ])
      ).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()))
    )
  )
);

it.live(FixtureLive)("Ledger approval adapter", (test) => {
  test.effect(
    "reads only current structured approvals for the exact run owner",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const approvals = yield* PendingApprovals;
        const requester = yield* seedOrganization("approval-feed");
        const outsider = yield* seedOrganization("approval-feed-foreign");
        const admin = yield* seedMember(
          requester.organizationId,
          "approval-feed-admin",
          "admin"
        );
        const now = new Date(yield* Clock.currentTimeMillis);
        const later = new Date(now.getTime() + 60_000);
        const ciphertext = new TextEncoder().encode(
          "unreadable-approval-canary"
        );
        const run = (id: string, owner = requester, state = "needs_input") => ({
          id,
          organizationId: owner.organizationId,
          requesterUserId: owner.userId,
          access: "credits",
          harness: "fake",
          title: ciphertext,
          source: ciphertext,
          state,
          bound: false,
          createdAt: now,
          updatedAt: now,
        });
        const own = run("arun_feed_owner");
        const other = run("arun_feed_admin", admin);
        const foreign = run("arun_feed_foreign", outsider);
        const finished = run("arun_feed_final", requester, "cancelled");
        const ask = (id: string, row = own): typeof agentAsk.$inferInsert => ({
          id,
          runId: row.id,
          organizationId: row.organizationId,
          requestLookup: new TextEncoder().encode(id),
          blocker: true,
          question: ciphertext,
          action: ciphertext,
          answer: ciphertext,
          status: "pending",
          expiresAt: later,
          createdAt: now,
        });
        const visible = ask("aask_feed_visible");
        yield* Effect.promise(async () => {
          await db.insert(agentRun).values([own, other, foreign, finished]);
          await db.insert(agentAsk).values([
            visible,
            ask("aask_feed_other_owner", other),
            ask("aask_feed_other_org", foreign),
            ask("aask_feed_final", finished),
            { ...ask("aask_feed_legacy"), requestLookup: null },
            { ...ask("aask_feed_expired"), expiresAt: now },
            { ...ask("aask_feed_decided"), status: "approved" },
            { ...ask("aask_feed_new"), createdAt: later },
            {
              ...ask("aask_feed_mismatched", foreign),
              organizationId: own.organizationId,
            },
          ]);
        });
        const query = {
          orgId: requester.organizationId,
          owner: requester.userId,
          before: now,
        };
        expect(yield* approvals.list(query)).toEqual([
          {
            id: visible.id,
            blocker: true,
            createdAt: now,
            openUrl: `${SITE}/w/agents?run=${own.id}`,
          },
        ]);
        expect(
          yield* approvals.list({ ...query, orgId: outsider.organizationId })
        ).toEqual([]);
        expect(
          (yield* approvals.list({ ...query, owner: admin.userId })).map(
            ({ id }) => id
          )
        ).toEqual(["aask_feed_other_owner"]);
        yield* Effect.promise(() =>
          db
            .update(agentAsk)
            .set({ status: "approved" })
            .where(eq(agentAsk.id, visible.id))
        );
        expect(yield* approvals.list(query)).toEqual([]);
      })
  );
});
