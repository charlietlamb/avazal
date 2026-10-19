import type { Database } from "@avazal/db/client";
import { aiSettings, smartLabel } from "@avazal/db/schema";
import type { Tx } from "@avazal/mail/event-log";
import type { Session } from "@avazal/schema/mail";
import {
  MAX_SMART_LABELS,
  SmartLabel,
  type SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail-ai";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Schema } from "effect";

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
  name: smartLabel.name,
  description: smartLabel.description,
  color: smartLabel.color,
};

const toSmartLabel = Schema.decodeUnknownSync(SmartLabel);

const insertValues = (owner: Session, label: NewLabel, now: Date) => ({
  ...label,
  organizationId: owner.organizationId,
  userId: owner.userId,
  createdAt: now,
  updatedAt: now,
});

export const seedLabels = async (
  db: Db,
  owner: Session,
  seeds: readonly NewLabel[],
  now: Date
) => {
  const [settings] = await db
    .select({ seededAt: aiSettings.labelsSeededAt })
    .from(aiSettings)
    .where(eq(aiSettings.userId, owner.userId));
  if (settings?.seededAt) {
    return;
  }
  await db.transaction(async (tx) => {
    const [marked] = await tx
      .insert(aiSettings)
      .values({
        userId: owner.userId,
        labelsSeededAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: aiSettings.userId,
        set: { labelsSeededAt: now, updatedAt: now },
        setWhere: isNull(aiSettings.labelsSeededAt),
      })
      .returning({ userId: aiSettings.userId });
    if (!marked) {
      return;
    }
    await tx
      .insert(smartLabel)
      .values(
        seeds.map((seed, order) =>
          insertValues(owner, seed, new Date(now.getTime() + order))
        )
      )
      .onConflictDoNothing();
  });
};

const ownedLabels = (db: Db | Tx, userId: string) =>
  db
    .select(labelColumns)
    .from(smartLabel)
    .where(eq(smartLabel.userId, userId))
    .orderBy(asc(smartLabel.createdAt), asc(smartLabel.id))
    .then((rows) => rows.map((row) => toSmartLabel(row)));

export const listLabels = (db: Db, userId: string) => ownedLabels(db, userId);

const lockedLabels = async (tx: Tx, userId: string) => {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`smart_labels:${userId}`}))`
  );
  return ownedLabels(tx, userId);
};

const NAME_INDEX = "smart_labels_user_name_idx";

const violatesNameIndex = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { code, constraint, cause } = error as {
    readonly cause?: unknown;
    readonly code?: unknown;
    readonly constraint?: unknown;
  };
  return (
    (code === "23505" && constraint === NAME_INDEX) || violatesNameIndex(cause)
  );
};

const nameTakenOnConflict = (write: Promise<LabelWrite>) =>
  write.catch((error: unknown): LabelWrite => {
    if (violatesNameIndex(error)) {
      return { _tag: "NameTaken" };
    }
    throw error;
  });

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const createLabel = (
  db: Db,
  owner: Session,
  label: NewLabel,
  now: Date
) =>
  nameTakenOnConflict(
    db.transaction(async (tx): Promise<LabelWrite> => {
      const existing = await lockedLabels(tx, owner.userId);
      if (existing.length >= MAX_SMART_LABELS) {
        return { _tag: "LimitReached" };
      }
      if (existing.some((other) => sameName(other.name, label.name))) {
        return { _tag: "NameTaken" };
      }
      await tx.insert(smartLabel).values(insertValues(owner, label, now));
      return { _tag: "Saved", label: toSmartLabel(label), previous: null };
    })
  );

export const updateLabel = (
  db: Db,
  owner: Session,
  label: NewLabel,
  now: Date
) =>
  nameTakenOnConflict(
    db.transaction(async (tx): Promise<LabelWrite> => {
      const existing = await lockedLabels(tx, owner.userId);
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
          name: label.name,
          description: label.description,
          color: label.color,
          updatedAt: now,
        })
        .where(eq(smartLabel.id, label.id));
      return { _tag: "Saved", label: toSmartLabel(label), previous };
    })
  );

export const removeLabel = (db: Db, userId: string, labelId: SmartLabelId) =>
  db
    .delete(smartLabel)
    .where(and(eq(smartLabel.id, labelId), eq(smartLabel.userId, userId)))
    .returning({ id: smartLabel.id })
    .then((rows) => rows.length > 0);
