import type { Database } from "@avazal/db/client";
import {
  githubInstallation,
  organization,
  workCompletion,
  workDevelopment,
  type workItem,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { WorkCompletionState } from "@avazal/schema/tasks/work-completion";
import { and, eq, isNotNull, isNull, lt, lte, min, ne, or } from "drizzle-orm";
import {
  type CompletionRow,
  type CompletionTransaction,
  completionScope,
  lockCompletionItem,
} from "../routes/work-completion-store";

const LEASE_MS = 60_000;
const query = tracedQuery("WorkCompletionLease");
const operation = (op: CompletionRow) =>
  and(eq(workCompletion.id, op.id), eq(workCompletion.fence, op.fence));

const allowsAutomatic = async (
  tx: CompletionTransaction,
  item: typeof workItem.$inferSelect,
  op: CompletionRow
) => {
  if (!(item.mergeEnabled && item.mergeRevision === op.ruleRevision)) {
    return false;
  }
  const [org] = await tx
    .select()
    .from(organization)
    .where(eq(organization.id, op.organizationId))
    .for("share");
  if (!org?.automaticWorkCompletion) {
    return false;
  }
  const [dev] = await tx
    .select()
    .from(workDevelopment)
    .where(
      and(
        eq(workDevelopment.workItemId, op.workItemId),
        eq(workDevelopment.organizationId, op.organizationId)
      )
    )
    .for("share");
  if (
    !dev?.projection ||
    dev.revision !== op.linkRevision ||
    dev.projection.selectionDisputed ||
    dev.projection.attention ||
    (dev.projection.branchesDeleted &&
      !dev.projection.pulls.some(
        (pull) =>
          pull.id === dev.projection?.selectedPullId &&
          pull.state === "merged" &&
          pull.number === op.pullNumber
      ))
  ) {
    return false;
  }
  const [grant] = await tx
    .select()
    .from(githubInstallation)
    .where(
      and(
        eq(githubInstallation.id, dev.installationId),
        eq(githubInstallation.organizationId, op.organizationId)
      )
    )
    .for("share");
  return grant?.repositoryIds.includes(dev.repositoryId) ?? false;
};

const busy = async (tx: CompletionTransaction, op: CompletionRow) => {
  const [active] = await tx
    .select({ id: workCompletion.id })
    .from(workCompletion)
    .where(
      and(
        completionScope(op),
        ne(workCompletion.id, op.id),
        or(
          eq(workCompletion.state, "applying"),
          and(
            eq(workCompletion.state, "unknown"),
            op.origin === "merge" ? undefined : isNotNull(workCompletion.dueAt)
          )
        )
      )
    )
    .limit(1);
  return active !== undefined;
};

const claim = async (
  tx: CompletionTransaction,
  op: CompletionRow,
  now: Date
) => {
  const item = await lockCompletionItem(tx, op);
  if (!item) {
    return;
  }
  if (op.state === "queued") {
    if (
      item.completionVersion !== op.version ||
      (op.origin === "merge" && !(await allowsAutomatic(tx, item, op)))
    ) {
      await tx
        .update(workCompletion)
        .set({ state: "cancelled", dueAt: null })
        .where(and(operation(op), eq(workCompletion.state, op.state)));
      return;
    }
    if (await busy(tx, op)) {
      return;
    }
  }
  const until = new Date(now.getTime() + LEASE_MS);
  const [claimed] = await tx
    .update(workCompletion)
    .set({
      state: op.state === "queued" ? "applying" : "unknown",
      fence: op.fence + 1,
      leaseUntil: until,
      dueAt: until,
    })
    .where(
      and(
        operation(op),
        eq(workCompletion.state, op.state),
        lte(workCompletion.dueAt, now)
      )
    )
    .returning();
  return claimed;
};

export const workCompletionLease = (db: typeof Database.Service) => ({
  read: (id: string) =>
    query("read")(async () => {
      const [row] = await db
        .select()
        .from(workCompletion)
        .where(eq(workCompletion.id, id));
      return row;
    }),
  due: (now: Date) =>
    query("due")(() =>
      db
        .select()
        .from(workCompletion)
        .where(lte(workCompletion.dueAt, now))
        .orderBy(workCompletion.dueAt, workCompletion.version)
        .limit(40)
    ),
  nextDue: () =>
    query("nextDue")(async () => {
      const [row] = await db
        .select({ dueAt: min(workCompletion.dueAt) })
        .from(workCompletion);
      return row?.dueAt ?? null;
    }),
  claim: (op: CompletionRow, now: Date) =>
    query("claim")(() => db.transaction((tx) => claim(tx, op, now))),
  settle: (
    op: CompletionRow,
    state: WorkCompletionState,
    changed: boolean,
    dueAt: Date | null
  ) =>
    query("settle")(() =>
      db.transaction(async (tx) => {
        const [settled] = await tx
          .update(workCompletion)
          .set({ state, changed, dueAt, leaseUntil: null })
          .where(and(operation(op), eq(workCompletion.state, op.state)))
          .returning({ id: workCompletion.id });
        if (settled && state === "verified" && op.origin === "repair") {
          await tx
            .update(workCompletion)
            .set({ state: "cancelled" })
            .where(
              and(
                completionScope(op),
                lt(workCompletion.version, op.version),
                eq(workCompletion.fieldId, op.fieldId),
                eq(workCompletion.desired, op.desired),
                eq(workCompletion.state, "unknown"),
                isNull(workCompletion.dueAt)
              )
            );
        }
      })
    ),
});
