import { Database } from "@avazal/db/client";
import { memberSettings } from "@avazal/db/schema";
import { LocalRunSettings } from "@avazal/schema/agents/local-run-access";
import type { Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Schema } from "effect";

const make = Effect.gen(function* () {
  const db = yield* Database;
  return {
    get: (owner: Session) =>
      Effect.gen(function* () {
        const [row] = yield* Effect.promise(() =>
          db
            .select({ access: memberSettings.localRunAccess })
            .from(memberSettings)
            .where(
              and(
                eq(memberSettings.organizationId, owner.organizationId),
                eq(memberSettings.userId, owner.userId)
              )
            )
            .limit(1)
        );
        return yield* Schema.decodeUnknown(LocalRunSettings)(row ?? {}).pipe(
          Effect.orDie
        );
      }).pipe(Effect.withSpan("LocalRunSettingsRepository.get")),
    put: (owner: Session, settings: LocalRunSettings) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const values = { localRunAccess: settings.access, updatedAt: now };
        yield* Effect.promise(() =>
          db
            .insert(memberSettings)
            .values({ ...owner, ...values, createdAt: now })
            .onConflictDoUpdate({
              target: [memberSettings.organizationId, memberSettings.userId],
              set: values,
            })
        );
        return settings;
      }).pipe(Effect.withSpan("LocalRunSettingsRepository.put")),
  };
});

export class LocalRunSettingsRepository extends Context.Tag(
  "@avazal/agents/LocalRunSettingsRepository"
)<LocalRunSettingsRepository, Effect.Effect.Success<typeof make>>() {}

export const LocalRunSettingsRepositoryLive = Layer.effect(
  LocalRunSettingsRepository,
  make
);
