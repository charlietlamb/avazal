import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { memberSettings } from "@avazal/db/schema";
import type { AiSettings } from "@avazal/schema/mail/ai";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { sealOne } from "../sealing/seal-one";
import { AiMemberSettings } from "../sealing/sealed-tables";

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

export const readSettings = (
  db: Db,
  sealed: SealedTablesShape,
  owner: SettingsOwner
): Effect.Effect<AiSettings> =>
  Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db.select(settingsColumns).from(memberSettings).where(ownSettings(owner))
    );
    const [row] = yield* sealed.open(AiMemberSettings, rows);
    return {
      draftsEnabled: row?.aiDraftsEnabled ?? false,
      instructions: row?.aiInstructions ?? "",
    };
  });

export const writeSettings = (
  db: Db,
  sealed: SealedTablesShape,
  owner: SettingsOwner,
  settings: AiSettings,
  now: Date
) =>
  Effect.gen(function* () {
    const cells = yield* sealOne(sealed, AiMemberSettings, {
      ...owner,
      aiInstructions: settings.instructions,
    });
    const values = {
      aiDraftsEnabled: settings.draftsEnabled,
      aiInstructions: cells.aiInstructions,
      updatedAt: now,
    };
    yield* Effect.promise(() =>
      db
        .insert(memberSettings)
        .values({ ...owner, ...values, createdAt: now })
        .onConflictDoUpdate({ target: settingsTarget, set: values })
    );
    return settings;
  });
