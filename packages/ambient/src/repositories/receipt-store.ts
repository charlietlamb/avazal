import { Database } from "@avazal/db/client";
import { ambientReceipt } from "@avazal/db/schema";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  AmbientEffect,
  BUDGETED_TEMPLATES,
  EffectReceipt,
  ReceiptId,
} from "@avazal/schema/ambient/effects";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Session } from "@avazal/schema/principal";
import { ObjectRef, type RefKey } from "@avazal/schema/refs/object-ref";
import type { DmRef } from "@avazal/schema/slack/messages";
import {
  and,
  count,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";

export interface Origin {
  readonly runId?: AgentRunId;
  readonly stepKey: string;
}

export interface NewReceipt {
  readonly actorId: string;
  readonly effect: AmbientEffect;
  readonly organizationId: string;
  readonly origin: Origin;
  readonly recipientId?: string;
  readonly subject: RefKey;
  readonly target: ObjectRef;
}

export interface StoredReceipt extends EffectReceipt {
  readonly actorId: string;
  readonly organizationId: string;
  readonly recipientId: string | null;
}

export interface ReceiptStoreShape {
  readonly among: (
    organizationId: string,
    ids: readonly ReceiptId[]
  ) => Effect.Effect<readonly StoredReceipt[]>;
  readonly atStep: (
    organizationId: string,
    stepKey: string
  ) => Effect.Effect<Option.Option<StoredReceipt>>;
  readonly byId: (id: ReceiptId) => Effect.Effect<Option.Option<StoredReceipt>>;
  readonly fillDm: (
    receipt: StoredReceipt,
    dm: Pick<DmRef, "channel" | "ts">
  ) => Effect.Effect<boolean>;
  readonly find: (
    organizationId: string,
    id: ReceiptId
  ) => Effect.Effect<Option.Option<StoredReceipt>>;
  readonly forSubjects: (
    organizationId: string,
    subjects: readonly RefKey[]
  ) => Effect.Effect<ReadonlyMap<RefKey, readonly StoredReceipt[]>>;
  readonly insert: (
    receipt: NewReceipt,
    at: Date
  ) => Effect.Effect<StoredReceipt>;
  readonly markQueued: (
    ids: readonly ReceiptId[],
    at: Date
  ) => Effect.Effect<void>;
  readonly noticesFor: (
    session: Session,
    from: Date,
    to: Date
  ) => Effect.Effect<readonly StoredReceipt[]>;
  readonly noticesSince: (
    recipientId: string,
    since: Date
  ) => Effect.Effect<number>;
  readonly ofRun: (
    organizationId: string,
    runId: AgentRunId
  ) => Effect.Effect<readonly StoredReceipt[]>;
  readonly undo: (
    organizationId: string,
    id: ReceiptId,
    by: string,
    at: Date
  ) => Effect.Effect<boolean>;
  readonly unqueued: (
    window: { readonly from: Date; readonly to: Date },
    limit: number
  ) => Effect.Effect<readonly StoredReceipt[]>;
}

export class ReceiptStore extends Context.Tag("@avazal/ambient/ReceiptStore")<
  ReceiptStore,
  ReceiptStoreShape
>() {}

type Row = typeof ambientReceipt.$inferSelect;

const isNotice = sql`${ambientReceipt.effect}->>'_tag' = 'Notify'`;
const isBudgetedNotice = and(
  isNotice,
  inArray(sql`${ambientReceipt.effect}->>'template'`, [...BUDGETED_TEMPLATES])
);

const unsent = and(
  isNotice,
  isNull(ambientReceipt.undoneAt),
  sql`${ambientReceipt.effect}->>'dmTs' is null`,
  sql`${ambientReceipt.effect}->>'queuedAt' is null`
);

const withEffect = (fields: Record<string, string>) =>
  sql`${ambientReceipt.effect} || ${JSON.stringify(fields)}::jsonb`;

const decodeReceipt = Schema.decodeUnknownSync(EffectReceipt);
const encodeEffect = Schema.encodeSync(AmbientEffect);
const encodeRef = Schema.encodeSync(ObjectRef);

const storedOf = (row: Row): StoredReceipt => ({
  ...decodeReceipt({
    id: row.id,
    effect: row.effect,
    target: row.targetRef,
    runId: row.runId ?? undefined,
    at: row.createdAt.toISOString(),
    undoneAt: row.undoneAt?.toISOString(),
  }),
  actorId: row.actorId,
  organizationId: row.organizationId,
  recipientId: row.recipientId,
});

export const ReceiptStoreLive = Layer.effect(
  ReceiptStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const one = (where: ReturnType<typeof and>) =>
      Effect.promise(() =>
        db.select().from(ambientReceipt).where(where).limit(1)
      ).pipe(Effect.map((rows) => Option.map(Arr.head(rows), storedOf)));

    const atStep = (organizationId: string, stepKey: string) =>
      one(
        and(
          eq(ambientReceipt.organizationId, organizationId),
          eq(ambientReceipt.stepKey, stepKey)
        )
      ).pipe(Effect.withSpan("ReceiptStore.atStep"));

    const find = (organizationId: string, id: ReceiptId) =>
      one(
        and(
          eq(ambientReceipt.organizationId, organizationId),
          eq(ambientReceipt.id, id)
        )
      ).pipe(Effect.withSpan("ReceiptStore.find"));

    const many = (where: ReturnType<typeof and>) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientReceipt)
          .where(where)
          .orderBy(ambientReceipt.createdAt)
      ).pipe(Effect.map(Arr.map(storedOf)));

    const among = (organizationId: string, ids: readonly ReceiptId[]) =>
      (Arr.isEmptyReadonlyArray(ids)
        ? Effect.succeed([])
        : many(
            and(
              eq(ambientReceipt.organizationId, organizationId),
              inArray(ambientReceipt.id, [...ids])
            )
          )
      ).pipe(Effect.withSpan("ReceiptStore.among"));

    const ofRun = (organizationId: string, runId: AgentRunId) =>
      many(
        and(
          eq(ambientReceipt.organizationId, organizationId),
          eq(ambientReceipt.runId, runId)
        )
      ).pipe(Effect.withSpan("ReceiptStore.ofRun"));

    const byId = (id: ReceiptId) =>
      one(eq(ambientReceipt.id, id)).pipe(Effect.withSpan("ReceiptStore.byId"));

    const fillDm = (
      receipt: StoredReceipt,
      dm: Pick<DmRef, "channel" | "ts">
    ) =>
      Effect.promise(() =>
        db
          .update(ambientReceipt)
          .set({ effect: withEffect({ dmChannel: dm.channel, dmTs: dm.ts }) })
          .where(
            and(
              eq(ambientReceipt.organizationId, receipt.organizationId),
              eq(ambientReceipt.id, receipt.id),
              isNotice,
              sql`${ambientReceipt.effect}->>'dmTs' is null`
            )
          )
          .returning({ id: ambientReceipt.id })
      ).pipe(
        Effect.map(Arr.isNonEmptyReadonlyArray),
        Effect.withSpan("ReceiptStore.fillDm")
      );

    const insert = (receipt: NewReceipt, at: Date) =>
      Effect.gen(function* () {
        const id = yield* makeBrandedId(ReceiptId, "arcp");
        const [row] = yield* Effect.promise(() =>
          db
            .insert(ambientReceipt)
            .values({
              id,
              organizationId: receipt.organizationId,
              runId: receipt.origin.runId ?? null,
              stepKey: receipt.origin.stepKey,
              actorId: receipt.actorId,
              recipientId: receipt.recipientId ?? null,
              effect: encodeEffect(receipt.effect),
              subjectKey: receipt.subject,
              targetRef: encodeRef(receipt.target),
              createdAt: at,
            })
            .onConflictDoNothing()
            .returning()
        );
        return row === undefined
          ? yield* Effect.flatten(
              atStep(receipt.organizationId, receipt.origin.stepKey)
            )
          : storedOf(row);
      }).pipe(Effect.orDie, Effect.withSpan("ReceiptStore.insert"));

    const markQueued = (ids: readonly ReceiptId[], at: Date) =>
      Effect.promise(() =>
        db
          .update(ambientReceipt)
          .set({ effect: withEffect({ queuedAt: at.toISOString() }) })
          .where(and(inArray(ambientReceipt.id, [...ids]), isNotice))
      ).pipe(Effect.asVoid, Effect.withSpan("ReceiptStore.markQueued"));

    const unqueued = (
      window: { readonly from: Date; readonly to: Date },
      limit: number
    ) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientReceipt)
          .where(
            and(
              unsent,
              gt(ambientReceipt.createdAt, window.from),
              lte(ambientReceipt.createdAt, window.to)
            )
          )
          .orderBy(ambientReceipt.createdAt)
          .limit(limit)
      ).pipe(
        Effect.map(Arr.map(storedOf)),
        Effect.withSpan("ReceiptStore.unqueued")
      );

    const forSubjects = (organizationId: string, subjects: readonly RefKey[]) =>
      (subjects.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select()
              .from(ambientReceipt)
              .where(
                and(
                  eq(ambientReceipt.organizationId, organizationId),
                  inArray(ambientReceipt.subjectKey, [...subjects])
                )
              )
              .orderBy(ambientReceipt.createdAt)
          )
      ).pipe(
        Effect.map((rows) => {
          const bySubject = new Map<RefKey, StoredReceipt[]>();
          for (const row of rows) {
            const key = row.subjectKey as RefKey;
            bySubject.set(key, [...(bySubject.get(key) ?? []), storedOf(row)]);
          }
          return bySubject as ReadonlyMap<RefKey, readonly StoredReceipt[]>;
        }),
        Effect.withSpan("ReceiptStore.forSubjects")
      );

    const noticesFor = (session: Session, from: Date, to: Date) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientReceipt)
          .where(
            and(
              eq(ambientReceipt.organizationId, session.organizationId),
              eq(ambientReceipt.recipientId, session.userId),
              isNotice,
              isNull(ambientReceipt.undoneAt),
              gt(ambientReceipt.createdAt, from),
              lte(ambientReceipt.createdAt, to)
            )
          )
          .orderBy(ambientReceipt.createdAt)
      ).pipe(
        Effect.map(Arr.map(storedOf)),
        Effect.withSpan("ReceiptStore.noticesFor")
      );

    const noticesSince = (recipientId: string, since: Date) =>
      Effect.promise(() =>
        db
          .select({ total: count() })
          .from(ambientReceipt)
          .where(
            and(
              eq(ambientReceipt.recipientId, recipientId),
              isBudgetedNotice,
              gte(ambientReceipt.createdAt, since)
            )
          )
      ).pipe(
        Effect.map(([row]) => row?.total ?? 0),
        Effect.withSpan("ReceiptStore.noticesSince")
      );

    const undo = (
      organizationId: string,
      id: ReceiptId,
      by: string,
      at: Date
    ) =>
      Effect.promise(() =>
        db
          .update(ambientReceipt)
          .set({ undoneAt: at, undoneBy: by })
          .where(
            and(
              eq(ambientReceipt.organizationId, organizationId),
              eq(ambientReceipt.id, id),
              isNull(ambientReceipt.undoneAt)
            )
          )
          .returning({ id: ambientReceipt.id })
      ).pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.withSpan("ReceiptStore.undo")
      );

    return ReceiptStore.of({
      among,
      atStep,
      byId,
      fillDm,
      find,
      forSubjects,
      insert,
      markQueued,
      noticesFor,
      noticesSince,
      ofRun,
      undo,
      unqueued,
    });
  })
);
