import { expect } from "bun:test";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/auth/connections/chat-providers";
import { Database } from "@avazal/db/client";
import { account, chatMember, member, user } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack } from "../chat/chat-write-harness";
import { authSession } from "../worker/worker-harness";

const segment = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const idToken = (claims: Record<string, unknown>) =>
  `${segment({ alg: "RS256" })}.${segment(claims)}.signature`;

const teammate = (slug: string) => `U0SIGN${slug.toUpperCase()}`;

const signedInWithSlack = (slug: string, slackUser: string, team: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const email = `${slug}@personal-mail.test`;
    const browser = yield* authSession;
    yield* signUp(browser, email);
    const [found] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    const id = found?.id ?? "";
    yield* Effect.promise(() =>
      db
        .update(account)
        .set({
          providerId: SLACK_SIGNIN_PROVIDER_ID,
          accountId: slackUser,
          idToken: idToken({
            sub: slackUser,
            email,
            email_verified: true,
            "https://slack.com/user_id": slackUser,
            "https://slack.com/team_id": team,
          }),
        })
        .where(eq(account.userId, id))
    );
    return { id, call: yield* apiClient(browser) };
  });

const connectedTeam = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.addUser({
      id: teammate(slug),
      name: slug,
      realName: slug,
      email: `${slug}@acme.test`,
    });
    return yield* connectSlack(`${slug}-owner`);
  });

const membershipsOf = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ organizationId: member.organizationId, role: member.role })
        .from(member)
        .where(eq(member.userId, id))
    )
  );

const refusedAs = (
  slug: string,
  flag: { isGuest: true } | { isDeleted: true }
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const team = yield* connectedTeam(slug);
    yield* Effect.promise(() =>
      db
        .update(chatMember)
        .set(flag)
        .where(
          and(
            eq(chatMember.workspaceId, team.workspaceId),
            eq(chatMember.externalId, teammate(slug))
          )
        )
    );
    const { id, call } = yield* signedInWithSlack(
      slug,
      teammate(slug),
      DEFAULT_WORKSPACE.team
    );

    const settings = yield* call("/v1/org/settings");

    expect([settings.status, settings.body._tag]).toEqual([
      403,
      "NoOrganization",
    ]);
    expect(yield* membershipsOf(id)).toEqual([]);
  }).pipe(Effect.scoped);

it.live(ChatApiHarness, 120_000)("continue with slack", (it) => {
  it.effect(
    "SP-10 a teammate in the connected Slack team joins that org, not an empty one",
    () =>
      Effect.gen(function* () {
        const team = yield* connectedTeam("sp10");
        const { id, call } = yield* signedInWithSlack(
          "sp10",
          teammate("sp10"),
          DEFAULT_WORKSPACE.team
        );

        const settings = yield* call("/v1/org/settings");

        expect(settings.status).toBe(200);
        expect(yield* membershipsOf(id)).toEqual([
          { organizationId: team.organizationId, role: "member" },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect("SP-07 a Slack guest of that team gets request access", () =>
    refusedAs("sp07", { isGuest: true })
  );

  it.effect("a deactivated member of that team gets request access", () =>
    refusedAs("revoked", { isDeleted: true })
  );

  it.effect(
    "SP-06 a Slack user from another team gets request access, even with a roster id that matches",
    () =>
      Effect.gen(function* () {
        yield* connectedTeam("sp06");
        const { id, call } = yield* signedInWithSlack(
          "sp06",
          teammate("sp06"),
          "T0OTHER"
        );

        const settings = yield* call("/v1/org/settings");

        expect([settings.status, settings.body._tag]).toEqual([
          403,
          "NoOrganization",
        ]);
        expect(yield* membershipsOf(id)).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
