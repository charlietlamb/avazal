import { AuthConfig } from "@avazal/auth/config";
import { Database } from "@avazal/db/client";
import { agentAsk, agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/harnesses/schema/run-state";
import { PendingApprovals } from "@avazal/ledger/inbox/pending-approvals";
import { StoreUnavailable } from "@avazal/ledger/schema/errors";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { and, eq, gt, isNotNull, lte, notInArray } from "drizzle-orm";
import { Clock, Config, Effect, Layer } from "effect";

export const LedgerPendingApprovalsLive = Layer.effect(
  PendingApprovals,
  Effect.gen(function* () {
    const db = yield* Database;
    const { origins } = yield* AuthConfig;
    const site = yield* Config.url("LEDGER_SITE_ORIGIN").pipe(
      Config.withDefault(new URL(origins.site))
    );
    return PendingApprovals.of({
      list: Effect.fn("PendingApprovals.list")(function* ({
        orgId,
        owner,
        before,
      }) {
        const now = new Date(yield* Clock.currentTimeMillis);
        const rows = yield* Effect.tryPromise({
          try: () =>
            db
              .select({
                id: agentAsk.id,
                runId: agentAsk.runId,
                createdAt: agentAsk.createdAt,
                blocker: agentAsk.blocker,
              })
              .from(agentAsk)
              .innerJoin(
                agentRun,
                and(
                  eq(agentRun.id, agentAsk.runId),
                  eq(agentRun.organizationId, agentAsk.organizationId)
                )
              )
              .where(
                and(
                  eq(agentAsk.organizationId, orgId),
                  eq(agentRun.requesterUserId, owner),
                  eq(agentAsk.status, "pending"),
                  isNotNull(agentAsk.requestLookup),
                  notInArray(agentRun.state, [...FINAL_STATES]),
                  gt(agentAsk.expiresAt, now),
                  lte(agentAsk.createdAt, before)
                )
              ),
          catch: () =>
            new StoreUnavailable({
              hint: "Workspace approvals could not be read; retry shortly",
            }),
        });
        return rows.map(({ runId, blocker, ...row }) => {
          const target = new URL(WORKSPACE_PATHS.agents, site);
          target.searchParams.set("run", runId);
          return { ...row, blocker: blocker === true, openUrl: target.href };
        });
      }),
    });
  })
);
