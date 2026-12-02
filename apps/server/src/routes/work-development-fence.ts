import { workDevelopment, workItem } from "@avazal/db/schema";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { and, eq, sql } from "drizzle-orm";
import { githubDevelopmentIdentity } from "./github-development-identity";
import type {
  CompletionTarget,
  CompletionTransaction,
} from "./work-completion-store";
import { completionItem } from "./work-completion-store";

type Projection = Omit<WorkDevelopment, "version">;
type DevelopmentRow = typeof workDevelopment.$inferSelect;

const pullIdOf = (projection?: Projection | null) => {
  if (projection?.kind === "pull") {
    const identity = githubDevelopmentIdentity(projection.url);
    return identity?.kind === "pull"
      ? projection.pulls.find(({ number }) => number === identity.number)?.id
      : undefined;
  }
  return projection?.selectedPullId ?? undefined;
};

const binding = (repositoryId: string, projection?: Projection | null) => {
  const pullId = pullIdOf(projection);
  return pullId ? { repositoryId, pullId } : undefined;
};

const bindingKey = (
  organizationId: string,
  repositoryId: string,
  pullId: string
) =>
  JSON.stringify(["work-development-pr", organizationId, repositoryId, pullId]);

const rowKey = (row?: DevelopmentRow) => {
  const bound = row && binding(row.repositoryId, row.projection);
  return (
    bound && bindingKey(row.organizationId, bound.repositoryId, bound.pullId)
  );
};

export const developmentItem = ({
  organizationId,
  workItemId,
}: CompletionTarget) =>
  and(
    eq(workDevelopment.organizationId, organizationId),
    eq(workDevelopment.workItemId, workItemId)
  );

export const readDevelopment = async (
  db: Pick<CompletionTransaction, "select">,
  target: CompletionTarget
) => {
  const [previous] = await db
    .select()
    .from(workDevelopment)
    .where(developmentItem(target));
  return previous;
};

const lockKeys = async (tx: CompletionTransaction, keys: readonly string[]) => {
  if (keys.length > 0) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(key) from (select distinct hashtextextended(ref, 0) as key from unnest(${sql.param(keys)}::text[]) as ref order by key) as keys`
    );
  }
};

export const lockDevelopmentChange = async (
  tx: CompletionTransaction,
  target: CompletionTarget & { readonly repositoryId?: string },
  previous?: DevelopmentRow,
  projection?: Projection
) => {
  const before = rowKey(previous);
  const next = target.repositoryId && binding(target.repositoryId, projection);
  await lockKeys(tx, [
    ...(before ? [before] : []),
    ...(next
      ? [bindingKey(target.organizationId, next.repositoryId, next.pullId)]
      : []),
  ]);
  const locked = await lockTarget(tx, target);
  return locked && rowKey(locked.previous) === before ? locked : undefined;
};

const lockTarget = async (
  tx: CompletionTransaction,
  target: CompletionTarget
) => {
  const [item] = await tx
    .select()
    .from(workItem)
    .where(completionItem(target))
    .for("no key update");
  if (!item) {
    return;
  }
  const [previous] = await tx
    .select()
    .from(workDevelopment)
    .where(developmentItem(target))
    .for("update");
  return { item, previous };
};

export type ExactDevelopmentTarget = CompletionTarget & {
  readonly repositoryId: string;
  readonly pullRequestId: string;
  readonly installationId: string;
  readonly grantBoundAt: Date;
  readonly expectedRevision: number;
};

export const lockCanonicalDevelopment = async (
  tx: CompletionTransaction,
  target: ExactDevelopmentTarget
) => {
  await lockKeys(tx, [
    bindingKey(
      target.organizationId,
      target.repositoryId,
      target.pullRequestId
    ),
  ]);
  return lockTarget(tx, target);
};

export const hasCanonicalDevelopment = async (
  tx: CompletionTransaction,
  { organizationId, repositoryId, pullRequestId }: ExactDevelopmentTarget
) => {
  const rows = await tx
    .select({ projection: workDevelopment.projection })
    .from(workDevelopment)
    .where(
      and(
        eq(workDevelopment.organizationId, organizationId),
        eq(workDevelopment.repositoryId, repositoryId),
        sql`(${workDevelopment.projection}->>'selectedPullId' = ${pullRequestId}
          or (${workDevelopment.projection}->>'kind' = 'pull'
            and ${workDevelopment.projection}->'pulls' @> ${JSON.stringify([{ id: pullRequestId }])}::jsonb))`
      )
    );
  return rows.some(({ projection }) => pullIdOf(projection) === pullRequestId);
};
