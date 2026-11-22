import { Database } from "@avazal/db/client";
import { ambientLabel } from "@avazal/db/schema";
import { Probability } from "@avazal/schema/ai/probability";
import type { LabelView } from "@avazal/schema/ambient/api";
import type {
  Classification,
  MessageRef,
} from "@avazal/schema/ambient/classification";
import { and, desc, eq, gte } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";

const RECENT_LIMIT = 500;

export interface AmbientLabelsShape {
  readonly exists: (message: MessageRef) => Effect.Effect<boolean>;
  readonly recent: (
    organizationId: string,
    since: Date
  ) => Effect.Effect<readonly LabelView[]>;
  readonly write: (
    organizationId: string,
    label: Classification,
    now: Date
  ) => Effect.Effect<boolean>;
}

export class AmbientLabels extends Context.Tag("@avazal/ai/AmbientLabels")<
  AmbientLabels,
  AmbientLabelsShape
>() {}

const probability = (value: number | null) =>
  value === null ? undefined : Probability.make(value);

const viewOf = (row: typeof ambientLabel.$inferSelect): LabelView => ({
  message: { source: row.source, id: row.messageId },
  type: row.type,
  typeP: Probability.make(row.typeP),
  incidentP: probability(row.incidentP),
  asksActionP: probability(row.asksActionP),
  source: row.labelSource,
  model: row.model ?? undefined,
  policyVersion: row.policyVersion,
  createdAt: row.createdAt,
});

export const AmbientLabelsLive = Layer.effect(
  AmbientLabels,
  Effect.gen(function* () {
    const db = yield* Database;

    const exists = (message: MessageRef) =>
      Effect.promise(() =>
        db
          .select({ id: ambientLabel.messageId })
          .from(ambientLabel)
          .where(
            and(
              eq(ambientLabel.source, message.source),
              eq(ambientLabel.messageId, message.id)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.withSpan("AmbientLabels.exists")
      );

    const write = (organizationId: string, label: Classification, now: Date) =>
      Effect.promise(() =>
        db
          .insert(ambientLabel)
          .values({
            source: label.message.source,
            messageId: label.message.id,
            organizationId,
            type: label.type,
            typeP: label.typeP,
            incidentP: label.incidentP ?? null,
            asksActionP: label.asksActionP ?? null,
            labelSource: label.source,
            model: label.model ?? null,
            policyVersion: label.policyVersion,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: ambientLabel.messageId })
      ).pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.withSpan("AmbientLabels.write"),
        Effect.annotateLogs({ organizationId, source: label.source })
      );

    const recent = (organizationId: string, since: Date) =>
      Effect.promise(() =>
        db
          .select()
          .from(ambientLabel)
          .where(
            and(
              eq(ambientLabel.organizationId, organizationId),
              gte(ambientLabel.createdAt, since)
            )
          )
          .orderBy(desc(ambientLabel.createdAt))
          .limit(RECENT_LIMIT)
      ).pipe(
        Effect.map((rows) => rows.map(viewOf)),
        Effect.withSpan("AmbientLabels.recent")
      );

    return AmbientLabels.of({ exists, recent, write });
  })
);
