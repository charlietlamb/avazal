import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import { aiSettings } from "@avazal/db/schema";
import type { AiSettings } from "@avazal/schema/mail-ai";
import { and, eq } from "drizzle-orm";
import { AiSettingsTable } from "./sealed-tables";

type Db = typeof Database.Service;

export interface SettingsOwner {
  readonly organizationId: string;
  readonly userId: string;
}

const DEFAULT_AI_SETTINGS: AiSettings = {
  draftsEnabled: false,
  instructions: "",
};

const settingsColumns = {
  userId: aiSettings.userId,
  organizationId: aiSettings.organizationId,
  draftsEnabled: aiSettings.draftsEnabled,
  instructions: aiSettings.instructions,
};

const toSettings = (
  row:
    | { readonly draftsEnabled: boolean; readonly instructions: string | null }
    | undefined
): AiSettings =>
  row === undefined
    ? DEFAULT_AI_SETTINGS
    : {
        draftsEnabled: row.draftsEnabled,
        instructions: row.instructions ?? "",
      };

export const readSettings = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: SettingsOwner
) => {
  const rows = await db
    .select(settingsColumns)
    .from(aiSettings)
    .where(
      and(
        eq(aiSettings.userId, owner.userId),
        eq(aiSettings.organizationId, owner.organizationId)
      )
    );
  const [row] = await sealed.open(AiSettingsTable, rows);
  return toSettings(row);
};

export const writeSettings = async (
  db: Db,
  sealed: SealedTablesAsync,
  owner: SettingsOwner,
  settings: AiSettings,
  now: Date
) => {
  const [cells] = await sealed.seal(AiSettingsTable, [
    { ...owner, instructions: settings.instructions },
  ]);
  if (cells === undefined) {
    return settings;
  }
  const values = {
    organizationId: owner.organizationId,
    draftsEnabled: settings.draftsEnabled,
    instructions: cells.instructions,
  };
  await db
    .insert(aiSettings)
    .values({ userId: owner.userId, ...values, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [aiSettings.userId, aiSettings.organizationId],
      set: { ...values, updatedAt: now },
    });
  return settings;
};
