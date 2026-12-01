import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import { asc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import {
  EntityMember,
  EntityOrganization,
  UserEntitiesFailed,
} from "./user-entities-schema";

export class UserEntityRepository extends Context.Tag(
  "@avazal/server/UserEntityRepository"
)<
  UserEntityRepository,
  {
    readonly organizations: () => Effect.Effect<
      readonly EntityOrganization[],
      UserEntitiesFailed
    >;
    readonly members: (
      organizationId: string
    ) => Effect.Effect<readonly EntityMember[], UserEntitiesFailed>;
  }
>() {}

export const UserEntityRepositoryLive = Layer.effect(
  UserEntityRepository,
  Effect.gen(function* () {
    const db = yield* Database;
    return {
      organizations: Effect.fn("UserEntityRepository.organizations")(() =>
        Effect.tryPromise({
          try: () =>
            db
              .select({ id: organization.id, name: organization.name })
              .from(organization)
              .orderBy(asc(organization.id)),
          catch: () =>
            new UserEntitiesFailed({ reason: "Organization query failed" }),
        }).pipe(
          Effect.flatMap(
            Schema.decodeUnknown(Schema.Array(EntityOrganization))
          ),
          Effect.timeout("30 seconds"),
          Effect.mapError(
            () =>
              new UserEntitiesFailed({
                reason: "Organization query failed or timed out",
              })
          )
        )
      ),
      members: Effect.fn("UserEntityRepository.members")(
        (organizationId: string) =>
          Effect.tryPromise({
            try: () =>
              db
                .select({ id: user.id, name: user.name })
                .from(member)
                .innerJoin(user, eq(user.id, member.userId))
                .where(eq(member.organizationId, organizationId))
                .orderBy(asc(user.id)),
            catch: () =>
              new UserEntitiesFailed({ reason: "Membership query failed" }),
          }).pipe(
            Effect.flatMap(Schema.decodeUnknown(Schema.Array(EntityMember))),
            Effect.timeout("30 seconds"),
            Effect.mapError(
              () =>
                new UserEntitiesFailed({
                  reason: `Membership query failed or timed out for ${organizationId}`,
                })
            )
          )
      ),
    };
  })
);
