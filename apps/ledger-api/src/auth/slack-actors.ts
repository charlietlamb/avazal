import { member } from "@avazal/accounts/tables/members";
import { user } from "@avazal/accounts/tables/users";
import {
  type Actor,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { AuthDatabase } from "./auth-database";
import { isAdminRole } from "./ledger-grants";

const actorOf = (row: {
  readonly name: string;
  readonly role: string;
  readonly userId: string;
}): Actor => ({
  userId: row.userId,
  label: `@${row.name}`,
  role: isAdminRole(row.role) ? "admin" : "member",
});

export const SlackActorsLive = Layer.effect(
  SlackActors,
  Effect.map(AuthDatabase, (db) =>
    SlackActors.of({
      fromUser: (orgId, userId) =>
        Effect.promise(() =>
          db
            .select({ userId: user.id, role: member.role, name: user.name })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(
              and(eq(member.organizationId, orgId), eq(member.userId, userId))
            )
            .limit(1)
        ).pipe(
          Effect.map(([found]) =>
            Option.fromNullable(found).pipe(Option.map(actorOf))
          )
        ),
    })
  )
);
