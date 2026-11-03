import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import { memberSettings } from "@avazal/db/schema";
import type { AiSettings } from "@avazal/schema/mail-ai";
import { and, eq } from "drizzle-orm";
import { AiMemberSettings } from "./sealed-tables";

type Db = typeof Database.Service;

export interface SettingsOwner {
  readonly organizationId: string;
  readonly userId: string;
}

export const ownSettings = (owner: SettingsOwner) =>
  and(
    eq(memberSettings.organizationId, owner.organizationId),
    eq(memberSettings.userId, owner.userId)
  );

export const settingsTarget = [
  memberSettings.organizationId,
  memberSettings.userId,
];

const settingsColumns = {
  organizationId: memberSettings.organizationId,
  userId: memberSettings.userId,
  aiDraftsEnabled: memberSettings.aiDraftsEnabled,
  aiInstructions: memberSettings.aiInstructions,
};

export const readSettings = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: SettingsOwner
): Promise<AiSettings> => {
  const rows = await db
    .select(settingsColumns)
    .from(memberSettings)
    .where(ownSettings(owner));
  const [row] = await sealed.open(AiMemberSettings, rows);
  return {
    draftsEnabled: row?.aiDraftsEnabled ?? false,
    instructions: row?.aiInstructions ?? "",
  };
};

export const writeSettings = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: SettingsOwner,
  settings: AiSettings,
  now: Date
) => {
  const [cells] = await sealed.seal(AiMemberSettings, [
    { ...owner, aiInstructions: settings.instructions },
  ]);
  if (cells === undefined) {
    return settings;
  }
  const values = {
    aiDraftsEnabled: settings.draftsEnabled,
    aiInstructions: cells.aiInstructions,
    updatedAt: now,
  };
  await db
    .insert(memberSettings)
    .values({ ...owner, ...values, createdAt: now })
    .onConflictDoUpdate({ target: settingsTarget, set: values });
  return settings;
};
