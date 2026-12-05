import { expect } from "bun:test";
import { member } from "@avazal/accounts/tables/members";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { SlackApiLive } from "@avazal/ledger/sources/slack/api/slack-api-live";
import { SlackInstalls } from "@avazal/ledger/sources/slack/store/slack-installs";
import {
  mayChoose,
  SlackActors,
} from "@avazal/ledger/sources/slack/targets/choice";
import { it } from "@avazal/testing/effect-test";
import { TestDatabaseConfig } from "@avazal/testing/test-database-config";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import { AuthDatabaseLive } from "../src/auth/auth-database";
import { SlackActorsLive } from "../src/auth/slack-actors";
import { Admin, AuthTables } from "./support/auth-tables";

interface SlackProfile {
  readonly confirmed: boolean;
  readonly email: string | null;
}

const slackUsers = new Map<string, SlackProfile>();
const slackCalls: string[] = [];

const FakeSlackHttp = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.sync(() => {
      const params = new URLSearchParams(
        new TextDecoder().decode(
          (request.body as { body: Uint8Array }).body ?? new Uint8Array()
        )
      );
      slackCalls.push(new URL(request.url).pathname);
      const found = slackUsers.get(params.get("user") ?? "");
      return HttpClientResponse.fromWeb(
        request,
        Response.json(
          found === undefined
            ? { ok: false, error: "user_not_found" }
            : {
                ok: true,
                user: {
                  is_email_confirmed: found.confirmed,
                  profile: found.email === null ? {} : { email: found.email },
                },
              }
        )
      );
    })
  )
);

const InstallsTest = Layer.succeed(SlackInstalls, {
  token: () => Effect.succeed(Option.some(Redacted.make("xoxb-test"))),
} as unknown as (typeof SlackInstalls)["Service"]);

const Harness = SlackActorsLive.pipe(
  Layer.provideMerge(InstallsTest),
  Layer.provideMerge(SlackApiLive.pipe(Layer.provide(FakeSlackHttp))),
  Layer.provideMerge(AuthDatabaseLive),
  Layer.provideMerge(AuthTables),
  Layer.provideMerge(DatabaseActivityLive),
  Layer.provideMerge(TestDatabaseConfig)
);

const now = new Date();

const seed = (
  id: string,
  role: string,
  email = `${id}@example.test`,
  emailVerified = true
) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      await admin.insert(user).values({
        id: `user_${id}`,
        name: `Name ${id}`,
        email,
        emailVerified,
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

const describeActor = Option.match({
  onNone: () => "none",
  onSome: (actor: { role: string; label: string }) =>
    `${actor.role}:${actor.label}`,
});

it.live(Harness)("slack actors", (test) => {
  test.effect(
    "an org owner or admin may choose channels, a plain member may not, and a stranger is no actor",
    () =>
      Effect.gen(function* () {
        yield* seed("owner", "owner");
        yield* seed("plain", "member");
        yield* seed("multi", "member, admin");
        const actors = yield* SlackActors;
        const roles = yield* Effect.forEach(
          ["owner", "plain", "multi", "stranger"],
          (id) => actors.fromUser("org_actors", `user_${id}`)
        );
        expect(roles.map(describeActor)).toEqual([
          "admin:@Name owner",
          "member:@Name plain",
          "admin:@Name multi",
          "none",
        ]);
      })
  );

  test.effect(
    "a Slack user resolves through their confirmed Slack email to the one ledger member with that email, and nothing else resolves",
    () =>
      Effect.gen(function* () {
        yield* seed("slackadmin", "admin", "Ada@Example.test");
        yield* seed("slackmember", "member", "bob@example.test");
        yield* seed("slackunverified", "owner", "eve@example.test", false);
        yield* seed("twinone", "owner", "twin@example.test");
        yield* seed("twintwo", "owner", "TWIN@example.test");
        slackUsers.clear();
        slackUsers.set("UADA", { confirmed: true, email: "ada@EXAMPLE.test" });
        slackUsers.set("UBOB", { confirmed: true, email: "bob@example.test" });
        slackUsers.set("UEVE", { confirmed: true, email: "eve@example.test" });
        slackUsers.set("UTWIN", {
          confirmed: true,
          email: "twin@example.test",
        });
        slackUsers.set("UNEW", { confirmed: false, email: "bob@example.test" });
        slackUsers.set("UNONE", { confirmed: true, email: null });
        slackUsers.set("UOUT", { confirmed: true, email: "out@example.test" });
        const actors = yield* SlackActors;
        const found = yield* Effect.forEach(
          ["UADA", "UBOB", "UEVE", "UTWIN", "UNEW", "UNONE", "UOUT", "UGONE"],
          (slackUser) => actors.fromSlack("org_actors", "src_1", slackUser)
        );
        expect(found.map(describeActor)).toEqual([
          "admin:@Name slackadmin",
          "member:@Name slackmember",
          "none",
          "none",
          "none",
          "none",
          "none",
          "none",
        ]);
        expect(new Set(slackCalls)).toEqual(new Set(["/api/users.info"]));
      })
  );

  test.effect(
    "a matching admin may choose, a non-matching user may not, and a matching member may only when members may choose",
    () =>
      Effect.gen(function* () {
        yield* seed("homeadmin", "admin", "home-admin@example.test");
        yield* seed("homemember", "member", "home-member@example.test");
        slackUsers.clear();
        slackUsers.set("UHA", {
          confirmed: true,
          email: "home-admin@example.test",
        });
        slackUsers.set("UHM", {
          confirmed: true,
          email: "home-member@example.test",
        });
        slackUsers.set("UHS", {
          confirmed: true,
          email: "stranger@example.test",
        });
        const actors = yield* SlackActors;
        const mayChooseFor = (membersMayChoose: boolean) =>
          Effect.forEach(["UHA", "UHM", "UHS"], (slackUser) =>
            actors
              .fromSlack("org_actors", "src_1", slackUser)
              .pipe(
                Effect.map(
                  (actor) =>
                    Option.isSome(actor) &&
                    mayChoose(membersMayChoose, actor.value)
                )
              )
          );
        expect(yield* mayChooseFor(false)).toEqual([true, false, false]);
        expect(yield* mayChooseFor(true)).toEqual([true, true, false]);
      })
  );
});
