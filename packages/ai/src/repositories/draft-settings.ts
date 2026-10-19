import type { Database } from "@avazal/db/client";
import { aiSettings } from "@avazal/db/schema";
import type { AiSettings } from "@avazal/schema/mail-ai";
import { eq } from "drizzle-orm";

type Db = typeof Database.Service;

const DEFAULT_AI_SETTINGS: AiSettings = {
  draftsEnabled: false,
  instructions: "",
};

export const readSettings = (db: Db, userId: string) =>
  db
    .select({
      draftsEnabled: aiSettings.draftsEnabled,
      instructions: aiSettings.instructions,
    })
    .from(aiSettings)
    .where(eq(aiSettings.userId, userId))
    .then(([row]): AiSettings => row ?? DEFAULT_AI_SETTINGS);

export const writeSettings = (
  db: Db,
  userId: string,
  settings: AiSettings,
  now: Date
) =>
  db
    .insert(aiSettings)
    .values({ userId, ...settings, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: aiSettings.userId,
      set: { ...settings, updatedAt: now },
    })
    .returning({
      draftsEnabled: aiSettings.draftsEnabled,
      instructions: aiSettings.instructions,
    })
    .then(([row]): AiSettings => row ?? settings);
