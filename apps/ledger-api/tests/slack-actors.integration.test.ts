import { expect } from "bun:test";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { SlackActors } from "@avazal/ledger/sources/slack/targets/choice";
import { it } from "@avazal/testing/effect-test";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { Effect, Layer, Option } from "effect";
import { AuthDatabaseLive } from "../src/auth/auth-database";
import { SlackActorsLive } from "../src/auth/slack-actors";
import { Admin, AuthTables } from "./support/auth-tables";

const Harness = SlackActorsLive.pipe(
  Layer.provideMerge(AuthDatabaseLive),
  Layer.provideMerge(AuthTables),
  Layer.provideMerge(DatabaseActivityLive),
  Layer.provideMerge(TestDatabaseConfig)
);

const now = new Date();

const seed = (id: string, role: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      await admin.insert(user).values({
        id: `user_${id}`,
        name: `Name ${id}`,
        email: `${id}@example.test`,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      });
      await admin
        .insert(organization)
        .values({ id: "org_actors", name: "A", slug: "actors", createdAt: now })
        .onConflictDoNothing();
      await admin.insert(member).values({
        id: `member_${id}`,
        organizationId: "org_actors",
        userId: `user_${id}`,
        role,
        createdAt: now,
      });
    })
  );

it.live(Harness)("slack actors", (test) => {
  test.effect(
    "an org owner or admin may choose channels, a plain member may not, and a stranger is no actor",
    () =>
      Effect.gen(function* () {
        yield* seed("owner", "owner");
        yield* seed("plain", "member");
        const actors = yield* SlackActors;
        const roles = yield* Effect.forEach(
          ["owner", "plain", "stranger"],
          (id) => actors.fromUser("org_actors", `user_${id}`)
        );
        expect(
          roles.map((found) =>
            Option.match(found, {
              onNone: () => "none",
              onSome: (actor) => `${actor.role}:${actor.label}`,
            })
          )
        ).toEqual(["admin:@Name owner", "member:@Name plain", "none"]);
      })
  );
});
