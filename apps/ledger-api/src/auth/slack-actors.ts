import { member } from "@avazal/accounts/tables/members";
import { user } from "@avazal/accounts/tables/users";
import { SlackApi } from "@avazal/ledger/sources/slack/api/slack-api";
import { usersInfo } from "@avazal/ledger/sources/slack/api/slack-methods";
import { SlackInstalls } from "@avazal/ledger/sources/slack/store/slack-installs";
import {
  type Actor,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { and, eq, type SQL, sql } from "drizzle-orm";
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
  Effect.gen(function* () {
    const db = yield* AuthDatabase;
    const api = yield* SlackApi;
    const installs = yield* SlackInstalls;

    const members = (orgId: string, where: SQL) =>
      Effect.promise(() =>
        db
          .select({ userId: user.id, role: member.role, name: user.name })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .where(and(eq(member.organizationId, orgId), where))
          .limit(2)
      );

    return SlackActors.of({
      fromUser: (orgId, userId) =>
        members(orgId, eq(member.userId, userId)).pipe(
          Effect.map(([found]) =>
            Option.fromNullable(found).pipe(Option.map(actorOf))
          )
        ),

      fromSlack: (orgId, sourceId, slackUserId) =>
        Effect.gen(function* () {
          const token = yield* installs.token(orgId, sourceId);
          if (Option.isNone(token)) {
            return Option.none<Actor>();
          }
          const email = yield* usersInfo(
            sourceId,
            token.value,
            slackUserId
          ).pipe(
            Effect.map((found) => found.email),
            Effect.provideService(SlackApi, api),
            Effect.catchAll(() => Effect.succeed(undefined))
          );
          if (email === undefined || email === null) {
            return Option.none<Actor>();
          }
          const found = yield* members(
            orgId,
            sql`lower(${user.email}) = ${email.toLowerCase()} and ${user.emailVerified}`
          );
          const [only, ...others] = found;
          return only !== undefined && others.length === 0
            ? Option.some(actorOf(only))
            : Option.none<Actor>();
        }).pipe(Effect.withSpan("SlackActors.fromSlack")),
    });
  })
);
