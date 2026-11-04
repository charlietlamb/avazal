import type { SealedTablesShape } from "@avazal/crypto/sealed-tables";
import type { Database } from "@avazal/db/client";
import { memberSettings, smartLabel } from "@avazal/db/schema";
import type { Tx } from "@avazal/mail/event-log";
import {
  MAX_SMART_LABELS,
  SmartLabel,
  type SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { ownSettings, settingsTarget } from "./member-settings";
import type { RunEffect } from "./run-effect";
import { sealOne } from "./seal-one";
import { SmartLabels } from "./sealed-tables";

type Db = typeof Database.Service;

export type NewLabel = SmartLabelInput & { readonly id: SmartLabelId };

export type LabelWrite =
  | {
      readonly _tag: "Saved";
      readonly label: SmartLabel;
      readonly previous: SmartLabel | null;
    }
  | { readonly _tag: "LimitReached" }
  | { readonly _tag: "NameTaken" }
  | { readonly _tag: "NotFound" };

const labelColumns = {
  id: smartLabel.id,
  organizationId: smartLabel.organizationId,
  name: smartLabel.name,
  description: smartLabel.description,
  color: smartLabel.color,
};

const toSmartLabel = Schema.decodeUnknownSync(SmartLabel);

const insertValues = (
  sealed: SealedTablesShape,
  owner: Session,
  labels: readonly NewLabel[],
  now: (order: number) => Date
) =>
  sealed.seal(
    SmartLabels,
    labels.map((label, order) => ({
      ...label,
      organizationId: owner.organizationId,
      userId: owner.userId,
      createdAt: now(order),
      updatedAt: now(order),
    }))
  );

export const seedLabels = (
  db: Db,
  sealed: SealedTablesShape,
  owner: Session,
  seeds: readonly NewLabel[],
  now: Date
) =>
  Effect.gen(function* () {
    const [settings] = yield* Effect.promise(() =>
      db
        .select({ seededAt: memberSettings.aiLabelsSeededAt })
        .from(memberSettings)
        .where(ownSettings(owner))
    );
    if (settings?.seededAt) {
      return;
    }
    const rows = yield* insertValues(
      sealed,
      owner,
      seeds,
      (order) => new Date(now.getTime() + order)
    );
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        const [marked] = await tx
          .insert(memberSettings)
          .values({
            userId: owner.userId,
            organizationId: owner.organizationId,
            aiLabelsSeededAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: settingsTarget,
            set: { aiLabelsSeededAt: now, updatedAt: now },
            setWhere: isNull(memberSettings.aiLabelsSeededAt),
          })
          .returning({ userId: memberSettings.userId });
        if (!marked) {
          return;
        }
        await tx.insert(smartLabel).values(rows).onConflictDoNothing();
      })
    );
  });

const ownedLabels = (db: Db | Tx, sealed: SealedTablesShape, userId: string) =>
  Effect.promise(() =>
    db
      .select(labelColumns)
      .from(smartLabel)
      .where(eq(smartLabel.userId, userId))
      .orderBy(asc(smartLabel.createdAt), asc(smartLabel.id))
  ).pipe(
    Effect.flatMap((rows) => sealed.open(SmartLabels, rows)),
    Effect.map((opened) =>
      opened.map(({ organizationId, ...label }) => toSmartLabel(label))
    )
  );

export const listLabels = (db: Db, sealed: SealedTablesShape, userId: string) =>
  ownedLabels(db, sealed, userId);

const lockedLabels = async (
  tx: Tx,
  sealed: SealedTablesShape,
  run: RunEffect,
  userId: string
) => {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`smart_labels:${userId}`}))`
  );
  return run(ownedLabels(tx, sealed, userId));
};

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const createLabel = (
  db: Db,
  sealed: SealedTablesShape,
  run: RunEffect,
  owner: Session,
  label: NewLabel,
  now: Date
) =>
  Effect.gen(function* () {
    const rows = yield* insertValues(sealed, owner, [label], () => now);
    return yield* Effect.promise(() =>
      db.transaction(async (tx): Promise<LabelWrite> => {
        const existing = await lockedLabels(tx, sealed, run, owner.userId);
        if (existing.length >= MAX_SMART_LABELS) {
          return { _tag: "LimitReached" };
        }
        if (existing.some((other) => sameName(other.name, label.name))) {
          return { _tag: "NameTaken" };
        }
        await tx.insert(smartLabel).values(rows);
        return { _tag: "Saved", label: toSmartLabel(label), previous: null };
      })
    );
  });

export const updateLabel = (
  db: Db,
  sealed: SealedTablesShape,
  run: RunEffect,
  owner: Session,
  label: NewLabel,
  now: Date
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, SmartLabels, {
      id: label.id,
      organizationId: owner.organizationId,
      name: label.name,
      description: label.description,
    });
    return yield* Effect.promise(() =>
      db.transaction(async (tx): Promise<LabelWrite> => {
        const existing = await lockedLabels(tx, sealed, run, owner.userId);
        const previous = existing.find((other) => other.id === label.id);
        if (!previous) {
          return { _tag: "NotFound" };
        }
        if (
          existing.some(
            (other) => other.id !== label.id && sameName(other.name, label.name)
          )
        ) {
          return { _tag: "NameTaken" };
        }
        await tx
          .update(smartLabel)
          .set({
            organizationId: owner.organizationId,
            name: cells.name,
            description: cells.description,
            color: label.color,
            updatedAt: now,
          })
          .where(eq(smartLabel.id, label.id));
        return { _tag: "Saved", label: toSmartLabel(label), previous };
      })
    );
  });

export const removeLabel = (db: Db, userId: string, labelId: SmartLabelId) =>
  db
    .delete(smartLabel)
    .where(and(eq(smartLabel.id, labelId), eq(smartLabel.userId, userId)))
    .returning({ id: smartLabel.id })
    .then((rows) => rows.length > 0);
