import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  agentConnection,
  agentIdentity,
  agentRun,
  user,
  workItem,
  workItemAgentClaim,
} from "@avazal/db/schema";
import { Provider } from "@avazal/schema/agents/connections/access";
import { harnessOfProvider } from "@avazal/schema/agents/connections/providers";
import {
  type AgentIdentityId,
  Fronts,
  type IdentityPicture,
  picturePath,
} from "@avazal/schema/agents/identity";
import { FINAL_STATES, RunState } from "@avazal/schema/agents/runs/events";
import {
  type CaptainSnapshot,
  HarnessId,
  Target,
} from "@avazal/schema/agents/runs/harness";
import {
  type AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { UserId } from "@avazal/schema/principal";
import {
  type AgentHandoffMode,
  type AgentRef,
  type ClaimSource,
  sameAgent,
} from "@avazal/schema/tasks/agent-claim";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Runtime, Schema } from "effect";
import { Rejected } from "../../domain/errors";
import type {
  AgentNames,
  ClaimRecord,
  ItemClaims,
} from "../../domain/tasks/agent-claim";
import type { Tx } from "../db/tx";
import { AgentClaimRows } from "../sealing/sealed-tables";
import { makeAgentHandoffs } from "./agent-handoffs";

export interface NewClaim {
  readonly agent: AgentRef;
  readonly captain: CaptainSnapshot | null;
  readonly linkedFrom: ClaimSource;
  readonly live: boolean;
  readonly runId: AgentRunId | null;
  readonly target: Target | null;
  readonly viaUserId: string | null;
}

interface NewHandoff extends NewClaim {
  readonly conversationId: string;
  readonly instructions?: string;
  readonly mode: AgentHandoffMode;
}

type StoredClaim = Omit<
  typeof workItemAgentClaim.$inferSelect,
  "instructions"
> & { readonly instructions: string | null };

const sameHandoff = (existing: StoredClaim, handoff: NewHandoff | undefined) =>
  handoff !== undefined &&
  existing.linkedFrom === "manual" &&
  (existing.instructions ?? undefined) === handoff.instructions &&
  (existing.handoffMode ?? "assign") === handoff.mode &&
  sameAgent(existing.agent, handoff.agent) &&
  existing.target?.id === handoff.target?.id &&
  (handoff.mode === "assign" || existing.viaUserId === handoff.viaUserId);

const replacementBlocked = async (
  tx: Tx,
  existing: StoredClaim | undefined
) => {
  if (existing?.launchRunId) {
    const [finished] = await tx
      .select({ id: agentRun.id })
      .from(agentRun)
      .where(
        and(
          eq(agentRun.organizationId, existing.organizationId),
          eq(agentRun.id, existing.launchRunId),
          inArray(agentRun.state, [...FINAL_STATES])
        )
      );
    if (finished === undefined) {
      return new Rejected({
        reason: "Stop or finish the linked run before changing the assignment.",
      });
    }
  }
  if (
    existing?.handoffMode === "inform" &&
    existing.deliveryRunId !== null &&
    existing.informedAt === null
  ) {
    return new Rejected({
      reason:
        "Delivery is not confirmed. Check the captain session before changing the assignment.",
    });
  }
  return null;
};

const decodeRunId = Schema.decodeUnknownSync(AgentRunId);
const decodeLaunchId = (id: string | null) =>
  id === null ? null : decodeRunId(id);

export interface RunAgent {
  readonly captain: CaptainSnapshot | null;
  readonly connectionId: AgentConnectionId | null;
  readonly target: Target | null;
}

export interface ClaimsRead {
  readonly claims: ReadonlyMap<WorkItemId, ItemClaims>;
  readonly names: AgentNames;
}

export interface AgentClaimsShape {
  readonly assign: (
    organizationId: string,
    workItemId: WorkItemId,
    claim: NewHandoff
  ) => Effect.Effect<AgentRunId | null, Rejected>;
  readonly end: (
    organizationId: string,
    workItemId: WorkItemId
  ) => Effect.Effect<void, Rejected>;
  readonly handoffs: ReturnType<typeof makeAgentHandoffs>;
  readonly read: (
    organizationId: string,
    workItemIds: readonly WorkItemId[]
  ) => Effect.Effect<ClaimsRead>;
  readonly record: (
    organizationId: string,
    workItemId: WorkItemId,
    claim: NewClaim
  ) => Effect.Effect<void, Rejected>;
  readonly renew: (
    organizationId: string,
    workItemId: WorkItemId
  ) => Effect.Effect<void>;
  readonly runAgent: (
    organizationId: string,
    runId: AgentRunId
  ) => Effect.Effect<Option.Option<RunAgent>>;
}

export class AgentClaims extends Context.Tag("@avazal/chat/AgentClaims")<
  AgentClaims,
  AgentClaimsShape
>() {}

const HISTORY = 10;

const decodeState = Schema.decodeUnknownSync(RunState);
const decodeHarness = Schema.decodeUnknownSync(HarnessId);
const decodeProvider = Schema.decodeUnknownOption(Provider);
const decodeFronts = Schema.decodeUnknownOption(Fronts);
const decodeTarget = Schema.decodeUnknownOption(Target);

const harnessOf = (provider: string) =>
  Option.getOrNull(Option.map(decodeProvider(provider), harnessOfProvider));

const claimColumns = {
  id: workItemAgentClaim.id,
  organizationId: workItemAgentClaim.organizationId,
  instructions: workItemAgentClaim.instructions,
  workItemId: workItemAgentClaim.workItemId,
  agent: workItemAgentClaim.agent,
  target: workItemAgentClaim.target,
  captain: workItemAgentClaim.captain,
  runId: agentRun.id,
  mode: workItemAgentClaim.handoffMode,
  informedAt: workItemAgentClaim.informedAt,
  deliveryRunId: workItemAgentClaim.deliveryRunId,
  linkedFrom: workItemAgentClaim.linkedFrom,
  links: workItemAgentClaim.links,
  heartbeatAt: workItemAgentClaim.heartbeatAt,
  createdAt: workItemAgentClaim.createdAt,
  endedAt: workItemAgentClaim.endedAt,
  viaUserId: workItemAgentClaim.viaUserId,
  viaName: user.name,
  runState: agentRun.state,
  runHarness: agentRun.harness,
  runCaptain: agentRun.captain,
  runUrl: agentRun.externalUrl,
  runUpdatedAt: agentRun.updatedAt,
};

const selectClaims = (
  db: Context.Tag.Service<typeof Database>,
  organizationId: string,
  workItemIds: readonly WorkItemId[]
) =>
  db
    .select(claimColumns)
    .from(workItemAgentClaim)
    .leftJoin(user, eq(user.id, workItemAgentClaim.viaUserId))
    .leftJoin(
      agentRun,
      and(
        eq(
          agentRun.id,
          sql`coalesce(${workItemAgentClaim.runId}, ${workItemAgentClaim.launchRunId})`
        ),
        eq(agentRun.organizationId, workItemAgentClaim.organizationId)
      )
    )
    .where(
      and(
        eq(workItemAgentClaim.organizationId, organizationId),
        inArray(workItemAgentClaim.workItemId, [...workItemIds])
      )
    )
    .orderBy(desc(workItemAgentClaim.createdAt));

type ClaimRow = Omit<
  Awaited<ReturnType<typeof selectClaims>>[number],
  "instructions"
> & { readonly instructions: string | null };

const informDeliveryOf = ({ mode, informedAt, deliveryRunId }: ClaimRow) => {
  if (mode !== "inform") {
    return;
  }
  if (informedAt !== null) {
    return "delivered";
  }
  return deliveryRunId === null ? "queued" : "unconfirmed";
};

const recordOf = (row: ClaimRow): ClaimRecord => ({
  agent: row.agent,
  instructions: row.instructions ?? undefined,
  mode: row.mode ?? undefined,
  informedAt: row.informedAt ?? undefined,
  informDelivery: informDeliveryOf(row),
  captain: row.captain,
  createdAt: row.createdAt,
  endedAt: row.endedAt,
  heartbeatAt: row.heartbeatAt,
  linkedFrom: row.linkedFrom as ClaimSource,
  links: row.links ?? [],
  runId: row.runId as AgentRunId | null,
  target: row.target,
  via:
    row.viaUserId === null
      ? null
      : { id: UserId.make(row.viaUserId), name: row.viaName ?? "Someone" },
  run:
    row.runState === null || row.runHarness === null
      ? null
      : {
          state: decodeState(row.runState),
          harness: decodeHarness(row.runHarness),
          captain: row.runCaptain,
          externalUrl: row.runUrl,
          updatedAt: row.runUpdatedAt ?? row.createdAt,
        },
});

const connectionIdsOf = (records: readonly ClaimRecord[]) =>
  records.flatMap(({ agent }) =>
    agent._tag === "Identity" ? [] : [agent.connectionId as string]
  );

export const AgentClaimsLive = Layer.effect(
  AgentClaims,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

    const activeOf = (organizationId: string, workItemId: WorkItemId) =>
      and(
        eq(workItemAgentClaim.organizationId, organizationId),
        eq(workItemAgentClaim.workItemId, workItemId),
        isNull(workItemAgentClaim.endedAt)
      );

    const connectionHarnesses = (organizationId: string, ids: string[]) =>
      ids.length === 0
        ? Effect.succeed(new Map<string, ReturnType<typeof harnessOf>>())
        : Effect.map(
            Effect.promise(() =>
              db
                .select({
                  id: agentConnection.id,
                  provider: agentConnection.provider,
                })
                .from(agentConnection)
                .where(
                  and(
                    eq(agentConnection.organizationId, organizationId),
                    inArray(agentConnection.id, [...new Set(ids)])
                  )
                )
            ),
            (rows) =>
              new Map(rows.map((row) => [row.id, harnessOf(row.provider)]))
          );

    const namesOf = (organizationId: string, records: readonly ClaimRecord[]) =>
      Effect.gen(function* () {
        const identityIds = [
          ...new Set(
            records.flatMap(({ agent }) =>
              agent._tag === "Identity" ? [agent.identityId] : []
            )
          ),
        ];
        const identities =
          identityIds.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select({
                    id: agentIdentity.id,
                    name: agentIdentity.name,
                    picture: agentIdentity.picture,
                    fronts: agentIdentity.fronts,
                  })
                  .from(agentIdentity)
                  .where(
                    and(
                      eq(agentIdentity.organizationId, organizationId),
                      inArray(agentIdentity.id, identityIds)
                    )
                  )
              );
        const fronts = identities.map((row) => ({
          ...row,
          fronts: Option.getOrNull(decodeFronts(row.fronts)),
        }));
        const harnesses = yield* connectionHarnesses(organizationId, [
          ...connectionIdsOf(records),
          ...fronts.flatMap(({ fronts: front }) =>
            front?._tag === "Connection" ? [front.connectionId as string] : []
          ),
        ]);
        const connections = new Map(
          [...harnesses].flatMap(([id, harness]) =>
            harness === null ? [] : [[id, harness] as const]
          )
        );
        const frontHarness = (front: Fronts | null) => {
          if (front?._tag === "Harness") {
            return front.harness;
          }
          return front?._tag === "Connection"
            ? (connections.get(front.connectionId) ?? null)
            : null;
        };
        return {
          connections,
          identities: new Map(
            fronts.map((row) => [
              row.id as AgentIdentityId,
              {
                name: row.name,
                picture: picturePath(row.picture as IdentityPicture),
                harness: frontHarness(row.fronts),
              },
            ])
          ),
        } satisfies AgentNames;
      });

    const read: AgentClaimsShape["read"] = (organizationId, workItemIds) =>
      Effect.gen(function* () {
        const records =
          workItemIds.length === 0
            ? []
            : (yield* sealed.open(
                AgentClaimRows,
                yield* Effect.promise(() =>
                  selectClaims(db, organizationId, workItemIds)
                )
              )).map((row) => ({ id: row.workItemId, record: recordOf(row) }));
        const claims = new Map<WorkItemId, ItemClaims>();
        for (const { id, record } of records) {
          const item = claims.get(id) ?? { active: null, history: [] };
          claims.set(
            id,
            record.endedAt === null
              ? { ...item, active: record }
              : {
                  ...item,
                  history: [...item.history, record].slice(0, HISTORY),
                }
          );
        }
        const names = yield* namesOf(
          organizationId,
          records.map(({ record }) => record)
        );
        return { claims, names };
      }).pipe(
        Effect.withSpan("AgentClaims.read"),
        Effect.annotateLogs({ items: workItemIds.length })
      );

    const replace = Effect.fn("AgentClaims.replace")(function* (
      organizationId: string,
      workItemId: WorkItemId,
      claim: NewClaim | null,
      handoff?: NewHandoff
    ) {
      const at = yield* now;
      const launchRunId =
        handoff?.mode === "start"
          ? yield* makeBrandedId(AgentRunId, "arun")
          : null;
      const run = Runtime.runPromise(yield* Effect.runtime<never>());
      const [row] =
        claim === null
          ? []
          : yield* sealed.seal(AgentClaimRows, [
              {
                id: crypto.randomUUID(),
                workItemId,
                organizationId,
                agent: claim.agent,
                target: claim.target,
                captain: claim.captain,
                runId: claim.runId,
                launchRunId,
                handoffMode: handoff?.mode,
                conversationId: handoff?.conversationId,
                instructions: handoff?.instructions ?? null,
                linkedFrom: claim.linkedFrom,
                viaUserId: claim.viaUserId,
                links: [],
                heartbeatAt: claim.live ? at : null,
                createdAt: at,
              },
            ]);
      const result = yield* Effect.promise(() =>
        db.transaction(async (tx) => {
          await tx
            .select({ id: workItem.id })
            .from(workItem)
            .where(
              and(
                eq(workItem.organizationId, organizationId),
                eq(workItem.id, workItemId)
              )
            )
            .for("update");
          const active = activeOf(organizationId, workItemId);
          const [existing] = await run(
            sealed.open(
              AgentClaimRows,
              await tx
                .select()
                .from(workItemAgentClaim)
                .where(active)
                .for("update")
            )
          );
          if (existing !== undefined && sameHandoff(existing, handoff)) {
            return decodeLaunchId(existing.launchRunId);
          }
          const blocked = await replacementBlocked(tx, existing);
          if (blocked !== null) {
            return blocked;
          }
          await tx
            .update(workItemAgentClaim)
            .set({ endedAt: at })
            .where(active);
          if (row !== undefined) {
            await tx.insert(workItemAgentClaim).values(row);
          }
          return launchRunId;
        })
      );
      return result instanceof Rejected ? yield* result : result;
    });

    const record: AgentClaimsShape["record"] = (
      organizationId,
      workItemId,
      claim
    ) =>
      replace(organizationId, workItemId, claim).pipe(
        Effect.asVoid,
        Effect.withSpan("AgentClaims.record"),
        Effect.annotateLogs({ workItemId, linkedFrom: claim.linkedFrom })
      );

    const assign: AgentClaimsShape["assign"] = (
      organizationId,
      workItemId,
      claim
    ) =>
      replace(organizationId, workItemId, claim, claim).pipe(
        Effect.withSpan("AgentClaims.assign"),
        Effect.annotateLogs({ workItemId, mode: claim.mode })
      );

    const renew: AgentClaimsShape["renew"] = (organizationId, workItemId) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .update(workItemAgentClaim)
            .set({ heartbeatAt: at })
            .where(activeOf(organizationId, workItemId))
        )
      ).pipe(
        Effect.asVoid,
        Effect.withSpan("AgentClaims.renew"),
        Effect.annotateLogs({ workItemId })
      );

    const end: AgentClaimsShape["end"] = (organizationId, workItemId) =>
      replace(organizationId, workItemId, null).pipe(
        Effect.asVoid,
        Effect.withSpan("AgentClaims.end"),
        Effect.annotateLogs({ workItemId })
      );

    const runAgent: AgentClaimsShape["runAgent"] = (organizationId, runId) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({
              connectionId: agentRun.connectionId,
              captain: agentRun.captain,
              target: agentRun.target,
            })
            .from(agentRun)
            .where(
              and(
                eq(agentRun.organizationId, organizationId),
                eq(agentRun.id, runId)
              )
            )
            .limit(1)
        ),
        ([row]) =>
          Option.map(
            Option.fromNullable(row),
            (found): RunAgent => ({
              connectionId: found.connectionId as AgentConnectionId | null,
              captain: found.captain,
              target: Option.getOrNull(decodeTarget(found.target)),
            })
          )
      ).pipe(
        Effect.withSpan("AgentClaims.runAgent"),
        Effect.annotateLogs({ runId })
      );

    return AgentClaims.of({
      assign,
      end,
      handoffs: makeAgentHandoffs(db, sealed),
      read,
      record,
      renew,
      runAgent,
    });
  })
);
