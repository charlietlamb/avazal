import type { Database } from "@avazal/db/client";
import { workCompletion, workItem } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkCompletion } from "@avazal/schema/tasks/work-completion";
import { WorkCompletionRequestId } from "@avazal/schema/tasks/work-completion";
import { and, eq } from "drizzle-orm";

export type CompletionRow = typeof workCompletion.$inferSelect;
export type CompletionTarget = Pick<
  CompletionRow,
  "organizationId" | "workItemId"
>;
export type CompletionTransaction = Parameters<
  Parameters<typeof Database.Service.transaction>[0]
>[0];
export type CompletionDraft = Pick<
  typeof workCompletion.$inferInsert,
  | "organizationId"
  | "workItemId"
  | "actorId"
  | "conversationId"
  | "fieldId"
  | "causeKey"
  | "origin"
  | "desired"
  | "ruleRevision"
  | "linkRevision"
  | "pullNumber"
>;

export const completionItem = ({
  organizationId,
  workItemId,
}: CompletionTarget) =>
  and(eq(workItem.organizationId, organizationId), eq(workItem.id, workItemId));

export const completionScope = ({
  organizationId,
  workItemId,
}: CompletionTarget) =>
  and(
    eq(workCompletion.organizationId, organizationId),
    eq(workCompletion.workItemId, workItemId)
  );

export const lockCompletionItem = async (
  tx: CompletionTransaction,
  target: CompletionTarget
) => {
  const [item] = await tx
    .select()
    .from(workItem)
    .where(completionItem(target))
    .for("update");
  return item;
};

export const receiptOf = (row: CompletionRow): WorkCompletion => ({
  id: WorkCompletionRequestId.make(row.id),
  version: row.version,
  desired: row.desired,
  state: row.state,
  origin: row.origin,
  pullNumber: row.pullNumber,
  changed: row.changed,
  inspecting: row.state === "unknown" && row.dueAt !== null,
});

const findCause = async (tx: CompletionTransaction, draft: CompletionDraft) => {
  const [row] = await tx
    .select()
    .from(workCompletion)
    .where(
      and(completionScope(draft), eq(workCompletion.causeKey, draft.causeKey))
    );
  return row;
};

const matchesRequest = (existing: CompletionRow, draft: CompletionDraft) =>
  existing.desired === draft.desired &&
  existing.actorId === draft.actorId &&
  existing.fieldId === draft.fieldId &&
  existing.origin === draft.origin;

const canRepair = (
  target: CompletionRow | undefined,
  draft: CompletionDraft,
  version: number
) =>
  target?.version === version &&
  (target.state === "failed" || target.state === "unknown") &&
  target.desired === draft.desired &&
  target.fieldId === draft.fieldId;

const repairMatches = async (
  tx: CompletionTransaction,
  draft: CompletionDraft,
  version: number,
  repair: string | undefined
) => {
  if (!repair) {
    return true;
  }
  const [target] = await tx
    .select()
    .from(workCompletion)
    .where(and(completionScope(draft), eq(workCompletion.id, repair)));
  return canRepair(target, draft, version);
};

export const enqueueWorkCompletion = async (
  tx: CompletionTransaction,
  item: typeof workItem.$inferSelect,
  draft: CompletionDraft,
  expectedVersion: number,
  now: Date
) => {
  const existing = await findCause(tx, draft);
  if (existing) {
    return matchesRequest(existing, draft) ? existing : undefined;
  }
  if (item.completionVersion !== expectedVersion) {
    return;
  }
  const version = item.completionVersion + 1;
  const disables = !draft.desired && item.mergeEnabled;
  await tx
    .update(workItem)
    .set({
      completionVersion: version,
      ...(disables
        ? {
            mergeEnabled: false,
            mergeRevision: item.mergeRevision + 1,
            mergeActorId: null,
            mergeEnabledAt: null,
            mergeBaseline: null,
          }
        : {}),
    })
    .where(completionItem(draft));
  const [op] = await tx
    .insert(workCompletion)
    .values({
      ...draft,
      version,
      state: "queued",
      dueAt: now,
    })
    .returning();
  return op;
};

const query = tracedQuery("WorkCompletionStore");
export const workCompletionStore = (db: typeof Database.Service) => ({
  newest: (organizationId: string, workItemId: WorkItemId, version: number) =>
    query("newest")(async () => {
      const [op] = await db
        .select()
        .from(workCompletion)
        .where(
          and(
            completionScope({ organizationId, workItemId }),
            eq(workCompletion.version, version)
          )
        );
      return op;
    }),
  request: (
    draft: CompletionDraft,
    version: number,
    repair: string | undefined,
    now: Date
  ) =>
    query("request")(() =>
      db.transaction(async (tx) => {
        const item = await lockCompletionItem(tx, draft);
        if (!item) {
          return;
        }
        const existing = await findCause(tx, draft);
        if (existing) {
          return matchesRequest(existing, draft) ? existing : undefined;
        }
        if (!(await repairMatches(tx, draft, version, repair))) {
          return;
        }
        return enqueueWorkCompletion(tx, item, draft, version, now);
      })
    ),
});
