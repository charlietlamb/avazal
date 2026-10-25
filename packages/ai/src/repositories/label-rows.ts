import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import { aiSettings, smartLabel } from "@avazal/db/schema";
import type { Tx } from "@avazal/mail/event-log";
import {
  MAX_SMART_LABELS,
  SmartLabel,
  type SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Schema } from "effect";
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
  sealed: SealedTablesAsync,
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

export const seedLabels = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  seeds: readonly NewLabel[],
  now: Date
) => {
  const [settings] = await db
    .select({ seededAt: aiSettings.labelsSeededAt })
    .from(aiSettings)
    .where(
      and(
        eq(aiSettings.userId, owner.userId),
        eq(aiSettings.organizationId, owner.organizationId)
      )
    );
  if (settings?.seededAt) {
    return;
  }
  const rows = await insertValues(
    sealed,
    owner,
    seeds,
    (order) => new Date(now.getTime() + order)
  );
  await db.transaction(async (tx) => {
    const [marked] = await tx
      .insert(aiSettings)
      .values({
        userId: owner.userId,
        organizationId: owner.organizationId,
        labelsSeededAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [aiSettings.userId, aiSettings.organizationId],
        set: { labelsSeededAt: now, updatedAt: now },
        setWhere: isNull(aiSettings.labelsSeededAt),
      })
      .returning({ userId: aiSettings.userId });
    if (!marked) {
      return;
    }
    await tx.insert(smartLabel).values(rows).onConflictDoNothing();
  });
};

const ownedLabels = async (
  db: Db | Tx,
  sealed: SealedTablesAsync,
  userId: string
) => {
  const rows = await db
    .select(labelColumns)
    .from(smartLabel)
    .where(eq(smartLabel.userId, userId))
    .orderBy(asc(smartLabel.createdAt), asc(smartLabel.id));
  const opened = await sealed.open(SmartLabels, rows);
  return opened.map(({ organizationId, ...label }) => toSmartLabel(label));
};

export const listLabels = (db: Db, sealed: SealedTablesAsync, userId: string) =>
  ownedLabels(db, sealed, userId);

const lockedLabels = async (
  tx: Tx,
  sealed: SealedTablesAsync,
  userId: string
) => {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`smart_labels:${userId}`}))`
  );
  return ownedLabels(tx, sealed, userId);
};

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const createLabel = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  label: NewLabel,
  now: Date
) => {
  const rows = await insertValues(sealed, owner, [label], () => now);
  return db.transaction(async (tx): Promise<LabelWrite> => {
    const existing = await lockedLabels(tx, sealed, owner.userId);
    if (existing.length >= MAX_SMART_LABELS) {
      return { _tag: "LimitReached" };
    }
    if (existing.some((other) => sameName(other.name, label.name))) {
      return { _tag: "NameTaken" };
    }
    await tx.insert(smartLabel).values(rows);
    return { _tag: "Saved", label: toSmartLabel(label), previous: null };
  });
};

export const updateLabel = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: Session,
  label: NewLabel,
  now: Date
) => {
  const [cells] = await sealed.seal(SmartLabels, [
    {
      id: label.id,
      organizationId: owner.organizationId,
      name: label.name,
      description: label.description,
    },
  ]);
  return db.transaction(async (tx): Promise<LabelWrite> => {
    const existing = await lockedLabels(tx, sealed, owner.userId);
    const previous = existing.find((other) => other.id === label.id);
    if (!(previous && cells)) {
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
  });
};

export const removeLabel = (db: Db, userId: string, labelId: SmartLabelId) =>
  db
    .delete(smartLabel)
    .where(and(eq(smartLabel.id, labelId), eq(smartLabel.userId, userId)))
    .returning({ id: smartLabel.id })
    .then((rows) => rows.length > 0);
