import { agentRun } from "@avazal/db/schema";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { isSlackAgentThread } from "@avazal/schema/agents/runs/run";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { Member } from "@avazal/schema/principal";
import { and, desc, eq, getTableColumns, inArray, type SQL } from "drizzle-orm";
import { Array as Arr, Effect, Option } from "effect";
import { viewColumns, viewOf } from "./run-rows";
import { linkedTo, ownedBy, type StoreContext } from "./run-store-context";
import type { RunThread } from "./run-store-shape";
import { SealedRuns } from "./sealed-rows";

const MAX_LIST = 200;

const threadColumns = {
  id: agentRun.id,
  organizationId: agentRun.organizationId,
  source: agentRun.source,
};

export const makeRunReads = ({ db, sealed }: StoreContext) => {
  const read = <K extends keyof typeof agentRun.$inferSelect>(
    fields: { readonly [P in K]: (typeof agentRun)[P] },
    where: SQL | undefined,
    limit = MAX_LIST
  ) =>
    Effect.promise(() =>
      db
        .select(fields)
        .from(agentRun)
        .where(where)
        .orderBy(desc(agentRun.updatedAt))
        .limit(limit)
    ).pipe(Effect.flatMap((found) => sealed.open(SealedRuns, found)));

  const rows = (where: SQL | undefined, limit = MAX_LIST) =>
    read(getTableColumns(agentRun), where, limit);

  const one = (where: SQL | undefined) => Effect.map(rows(where, 1), Arr.head);

  const views = (where: SQL | undefined) =>
    Effect.map(read(viewColumns, where), Arr.map(viewOf));

  return {
    one,
    list: (member: Member) =>
      views(ownedBy(member)).pipe(Effect.withSpan("RunStore.list")),
    listForTriggers: (
      organizationId: string,
      triggerIds: readonly TriggerId[]
    ) =>
      (Arr.isEmptyReadonlyArray(triggerIds)
        ? Effect.succeed([])
        : views(
            and(
              eq(agentRun.organizationId, organizationId),
              inArray(agentRun.triggerId, [...triggerIds])
            )
          )
      ).pipe(Effect.withSpan("RunStore.listForTriggers")),
    find: (member: Member, runId: AgentRunId) =>
      one(and(ownedBy(member), eq(agentRun.id, runId))).pipe(
        Effect.withSpan("RunStore.find")
      ),
    row: (runId: string) =>
      one(eq(agentRun.id, runId)).pipe(Effect.withSpan("RunStore.row")),
    rowsOf: (organizationId: string, runIds: readonly AgentRunId[]) =>
      Arr.isEmptyReadonlyArray(runIds)
        ? Effect.succeed([])
        : rows(
            and(
              eq(agentRun.organizationId, organizationId),
              inArray(agentRun.id, [...runIds])
            ),
            runIds.length
          ).pipe(Effect.withSpan("RunStore.rowsOf")),
    inThread: (thread: RunThread) =>
      read(
        threadColumns,
        and(ownedBy(thread), eq(agentRun.connectionId, thread.connectionId))
      ).pipe(
        Effect.map(
          Arr.findFirst(
            ({ source }) =>
              source._tag === "ChatThread" &&
              !isSlackAgentThread(source) &&
              source.conversationId === thread.conversationId &&
              source.threadRootId === thread.threadRootId
          )
        ),
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeedNone,
            onSome: ({ id }) => one(eq(agentRun.id, id)),
          })
        ),
        Effect.withSpan("RunStore.inThread")
      ),
    linked: (organizationId: string, harness: string, externalId: string) =>
      rows(linkedTo(organizationId, harness, externalId)).pipe(
        Effect.withSpan("RunStore.linked")
      ),
  };
};
