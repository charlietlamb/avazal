import { member } from "@avazal/accounts/tables/members";
import { user } from "@avazal/accounts/tables/users";
import { SlackActors } from "@avazal/ledger/sources/slack/targets/choice";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { AuthDatabase } from "./auth-database";

const ADMIN_ROLES = new Set(["owner", "admin"]);

export const SlackActorsLive = Layer.effect(
  SlackActors,
  Effect.map(AuthDatabase, (db) =>
    SlackActors.of({
      fromUser: (orgId, userId) =>
        Effect.promise(() =>
          db
            .select({ role: member.role, name: user.name })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(
              and(eq(member.organizationId, orgId), eq(member.userId, userId))
            )
            .limit(1)
        ).pipe(
          Effect.map(([found]) =>
            Option.fromNullable(found).pipe(
              Option.map((row) => ({
                userId,
                label: `@${row.name}`,
                role: ADMIN_ROLES.has(row.role)
                  ? ("admin" as const)
                  : ("member" as const),
              }))
            )
          )
        ),
      fromSlack: () => Effect.succeed(Option.none()),
    })
  )
);
