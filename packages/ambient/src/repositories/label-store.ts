import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { ambientLabel, triggerMatch } from "@avazal/db/schema";
import { Probability } from "@avazal/schema/ai/probability";
import {
  type Classification,
  LabelSource,
  type MessageRef,
  MessageSource,
  MessageType,
} from "@avazal/schema/ambient/classification";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { LabelTexts } from "./label-texts";

export const LabelAnswers = Schema.Struct({
  messageType: Schema.partial(
    Schema.Record({ key: MessageType, value: Probability })
  ),
  about: Schema.Record({ key: Schema.String, value: Probability }),
});
export type LabelAnswers = typeof LabelAnswers.Type;

export interface StoredLabel extends Classification {
  readonly at: Date;
  readonly matched: readonly TriggerId[];
  readonly threadId: string | null;
}

export interface LabelStored {
  readonly answers?: LabelAnswers;
  readonly text?: string;
}

export type LabelSeen = "new" | "same" | "changed";

export interface LabelStoreShape {
  readonly insert: (
    organizationId: string,
    label: Classification,
    threadId: string | null,
    at: Date,
    stored?: LabelStored
  ) => Effect.Effect<boolean>;
  readonly match: (
    organizationId: string,
    ref: MessageRef,
    threadId: string | null,
    triggerIds: readonly TriggerId[],
    at: Date
  ) => Effect.Effect<readonly TriggerId[]>;
  readonly of: (
    organizationId: string,
    refs: readonly MessageRef[]
  ) => Effect.Effect<readonly StoredLabel[]>;
  readonly recent: (
    organizationId: string,
    message: MessageRef,
    types: readonly MessageType[],
    since: Date,
    limit: number,
    threadId?: string | null
  ) => Effect.Effect<readonly MessageRef[]>;
  readonly seen: (
    organizationId: string,
    ref: MessageRef,
    text: string
  ) => Effect.Effect<LabelSeen>;
  readonly since: (
    organizationId: string,
    since: Date
  ) => Effect.Effect<readonly StoredLabel[]>;
}

export class LabelStore extends Context.Tag("@avazal/ambient/LabelStore")<
  LabelStore,
  LabelStoreShape
>() {}

const SHADOW_LIMIT = 500;

type LabelRow = typeof ambientLabel.$inferSelect;

const decodeSource = Schema.decodeUnknownSync(MessageSource);
const decodeType = Schema.decodeUnknownSync(MessageType);
const decodeLabelSource = Schema.decodeUnknownSync(LabelSource);
const encodeAnswers = Schema.encodeSync(LabelAnswers);
const probability = (value: number) => value as Probability;
const optionalProbability = (value: number | null) =>
  value === null ? undefined : probability(value);

const refWhere = <T extends typeof ambientLabel | typeof triggerMatch>(
  table: T,
  ref: MessageRef
) =>
  and(
    eq(table.messageSource, ref.source),
    eq(table.conversationId, ref.conversationId),
    eq(table.messageId, ref.id)
  );

const refKey = (row: {
  readonly conversationId: string;
  readonly messageId: string;
  readonly messageSource: string;
}) => `${row.messageSource}:${row.conversationId}:${row.messageId}`;

export const LabelStoreLive = Layer.effect(
  LabelStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const textHmac = (
      organizationId: string,
      ref: MessageRef,
      text: string | undefined
    ) =>
      text === undefined
        ? Effect.succeed(null)
        : Effect.map(
            sealed.seal(LabelTexts, [
              {
                organizationId,
                messageSource: ref.source,
                conversationId: ref.conversationId,
                messageId: ref.id,
                text,
              },
            ]),
            ([row]) => row?.textHmac ?? null
          );

    const seen = (organizationId: string, ref: MessageRef, text: string) =>
      Effect.gen(function* () {
        const same = yield* sealed.lookup(
          LabelTexts,
          "textHmac",
          organizationId,
          text
        );
        const rows = yield* Effect.promise(() =>
          db
            .select({ same: sql<boolean>`coalesce(${same}, false)` })
            .from(ambientLabel)
            .where(refWhere(ambientLabel, ref))
            .limit(1)
        );
        const [row] = rows;
        if (row === undefined) {
          return "new" as const;
        }
        return row.same ? ("same" as const) : ("changed" as const);
      }).pipe(Effect.withSpan("LabelStore.seen"));

    const insert = (
      organizationId: string,
      label: Classification,
      threadId: string | null,
      at: Date,
      stored: LabelStored = {}
    ) =>
      Effect.gen(function* () {
        const labelled = {
          threadId,
          type: label.type,
          typeP: label.typeP,
          incidentP: label.incidentP ?? null,
          asksActionP: label.asksActionP ?? null,
          source: label.source,
          model: label.model ?? null,
          policyVersion: label.policyVersion,
          answers:
            stored.answers === undefined ? null : encodeAnswers(stored.answers),
          textHmac: yield* textHmac(organizationId, label.message, stored.text),
        };
        const rows = yield* Effect.promise(() =>
          db
            .insert(ambientLabel)
            .values({
              messageSource: label.message.source,
              conversationId: label.message.conversationId,
              messageId: label.message.id,
              organizationId,
              createdAt: at,
              ...labelled,
            })
            .onConflictDoUpdate({
              target: [
                ambientLabel.messageSource,
                ambientLabel.conversationId,
                ambientLabel.messageId,
              ],
              set: labelled,
              setWhere: sql`${ambientLabel.textHmac} is distinct from excluded.text_hmac and excluded.text_hmac is not null`,
            })
            .returning({ id: ambientLabel.messageId })
        );
        return rows.length > 0;
      }).pipe(Effect.withSpan("LabelStore.insert"));

    const match = (
      organizationId: string,
      ref: MessageRef,
      threadId: string | null,
      triggerIds: readonly TriggerId[],
      at: Date
    ) =>
      triggerIds.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .insert(triggerMatch)
              .values(
                triggerIds.map((triggerId) => ({
                  triggerId,
                  messageSource: ref.source,
                  conversationId: ref.conversationId,
                  messageId: ref.id,
                  organizationId,
                  threadId,
                  createdAt: at,
                }))
              )
              .onConflictDoNothing()
              .returning({ triggerId: triggerMatch.triggerId })
          ).pipe(
            Effect.map((rows) =>
              triggerIds.filter((id) =>
                rows.some((row) => row.triggerId === id)
              )
            ),
            Effect.withSpan("LabelStore.match")
          );

    const stored = (organizationId: string, rows: readonly LabelRow[]) =>
      Effect.gen(function* () {
        const matches =
          rows.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select()
                  .from(triggerMatch)
                  .where(
                    and(
                      eq(triggerMatch.organizationId, organizationId),
                      inArray(
                        triggerMatch.messageId,
                        rows.map((row) => row.messageId)
                      )
                    )
                  )
              );
        return rows.map(
          (row): StoredLabel => ({
            message: {
              source: decodeSource(row.messageSource),
              conversationId: row.conversationId,
              id: row.messageId,
            },
            type: decodeType(row.type),
            typeP: probability(row.typeP),
            incidentP: optionalProbability(row.incidentP),
            asksActionP: optionalProbability(row.asksActionP),
            source: decodeLabelSource(row.source),
            model: row.model ?? undefined,
            policyVersion: row.policyVersion,
            threadId: row.threadId,
            at: row.createdAt,
            matched: matches
              .filter((found) => refKey(found) === refKey(row))
              .map((found) => found.triggerId as TriggerId),
          })
        );
      });

    const since = (organizationId: string, from: Date) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientLabel)
          .where(
            and(
              eq(ambientLabel.organizationId, organizationId),
              gte(ambientLabel.createdAt, from)
            )
          )
          .orderBy(desc(ambientLabel.createdAt))
          .limit(SHADOW_LIMIT)
      ).pipe(
        Effect.flatMap((rows) => stored(organizationId, rows)),
        Effect.withSpan("LabelStore.since")
      );

    const of = (organizationId: string, refs: readonly MessageRef[]) => {
      const wanted = new Set(
        refs.map((ref) =>
          refKey({
            messageSource: ref.source,
            conversationId: ref.conversationId,
            messageId: ref.id,
          })
        )
      );
      return refs.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select()
              .from(ambientLabel)
              .where(
                and(
                  eq(ambientLabel.organizationId, organizationId),
                  inArray(ambientLabel.conversationId, [
                    ...new Set(refs.map((ref) => ref.conversationId)),
                  ]),
                  inArray(ambientLabel.messageId, [
                    ...new Set(refs.map((ref) => ref.id)),
                  ])
                )
              )
          ).pipe(
            Effect.flatMap((rows) =>
              stored(
                organizationId,
                rows.filter((row) => wanted.has(refKey(row)))
              )
            ),
            Effect.withSpan("LabelStore.of")
          );
    };

    const recent = (
      organizationId: string,
      message: MessageRef,
      types: readonly MessageType[],
      from: Date,
      limit: number,
      threadId: string | null = null
    ) =>
      Effect.promise(() =>
        db
          .select({ id: ambientLabel.messageId })
          .from(ambientLabel)
          .where(
            and(
              eq(ambientLabel.organizationId, organizationId),
              eq(ambientLabel.messageSource, message.source),
              eq(ambientLabel.conversationId, message.conversationId),
              ne(ambientLabel.messageId, message.id),
              ne(ambientLabel.source, "fallback"),
              inArray(ambientLabel.type, [...types]),
              gte(ambientLabel.createdAt, from),
              threadId === null
                ? undefined
                : eq(ambientLabel.threadId, threadId)
            )
          )
          .orderBy(desc(ambientLabel.createdAt))
          .limit(limit)
      ).pipe(
        Effect.map((rows) =>
          rows.map(({ id }): MessageRef => ({ ...message, id }))
        ),
        Effect.withSpan("LabelStore.recent")
      );

    return LabelStore.of({ insert, match, of, recent, seen, since });
  })
);
