import { Database } from "@avazal/db/client";
import { member, memberSettings } from "@avazal/db/schema";
import { LocalRunSettings } from "@avazal/schema/agents/local-run-access";
import { LocalRunMembersInvalid } from "@avazal/schema/agents/local-run-settings-api";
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
            .select({
              access: memberSettings.localRunAccess,
              members: memberSettings.localRunMembers,
            })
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
        const members = [...new Set(settings.members)].filter(
          (id) => id !== owner.userId
        );
        const organizationMembers = yield* Effect.promise(() =>
          db
            .select({ userId: member.userId })
            .from(member)
            .where(eq(member.organizationId, owner.organizationId))
        );
        const allowed = new Set(
          organizationMembers.map(({ userId }) => userId)
        );
        if (members.some((id) => !allowed.has(id))) {
          return yield* Effect.fail(
            new LocalRunMembersInvalid({
              message: "Choose members of your workspace.",
            })
          );
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        const values = {
          localRunAccess: settings.access,
          localRunMembers: members,
          updatedAt: now,
        };
        yield* Effect.promise(() =>
          db
            .insert(memberSettings)
            .values({ ...owner, ...values, createdAt: now })
            .onConflictDoUpdate({
              target: [memberSettings.organizationId, memberSettings.userId],
              set: values,
            })
        );
        return { ...settings, members };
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
