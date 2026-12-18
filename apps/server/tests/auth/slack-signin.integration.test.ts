import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatMember, member, user } from "@avazal/db/schema";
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
import {
  continueWithSlack,
  LINK_SLACK,
  SIGN_IN_WITH_SLACK,
  signedInWithSlack,
  slackAccountsOf,
  userIdOf,
} from "./slack-signin-harness";

const verifiedUser = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const session = yield* authSession;
    yield* signUp(session, email);
    yield* Effect.promise(() =>
      db.update(user).set({ emailVerified: true }).where(eq(user.email, email))
    );
    return { session, id: yield* userIdOf(email) };
  });

const slackUser = (id: string, email: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.addUser({ id, name: id, realName: id, email });
    yield* fake.consentAs(id);
  });

const sessionUserOf = (session: {
  readonly get: (path: string) => Promise<Response>;
}) =>
  Effect.promise(async () => {
    const response = await session.get("/api/auth/get-session");
    const body: { readonly user?: { readonly id: string } } | null =
      await response.json();
    return body?.user?.id ?? null;
  });

const usersWith = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    )
  ).pipe(Effect.map((rows) => rows.length));

const teammate = (slug: string) => `U0SIGN${slug.toUpperCase()}`;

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

const ownsSeparateWorkspace = (
  memberships: readonly { organizationId: string; role: string }[],
  slackOrganizationId: string
) => {
  expect(memberships).toHaveLength(1);
  expect(memberships[0]?.role).toBe("owner");
  expect(memberships[0]?.organizationId).not.toBe(slackOrganizationId);
};

const firstUseAs = (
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

    expect((yield* call("/v1/access")).status).toBe(204);
    expect(yield* call("/v1/chat/workspaces")).toEqual({
      status: 200,
      body: [],
    });
    ownsSeparateWorkspace(yield* membershipsOf(id), team.organizationId);
  }).pipe(Effect.scoped);

it.live(ChatApiHarness, 120_000)("continue with slack", (it) => {
  it.effect(
    "SP-10 a teammate in the connected Slack team joins that org, not an empty one",
    () =>
      Effect.gen(function* () {
        const team = yield* connectedTeam("sp10");
        yield* (yield* SlackFake).consentAs(teammate("sp10"));
        const browser = yield* authSession;
        yield* continueWithSlack(browser, SIGN_IN_WITH_SLACK);
        const id = yield* userIdOf("sp10@acme.test");

        const settings = yield* (yield* apiClient(browser))("/v1/org/settings");

        expect(settings.status).toBe(200);
        expect(yield* membershipsOf(id)).toEqual([
          { organizationId: team.organizationId, role: "member" },
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-12 and SP-13 Slack sign-in with someone else's email never reaches their account and makes no second user",
    () =>
      Effect.gen(function* () {
        const victim = yield* verifiedUser("sp13@acme.test");
        yield* slackUser("U0SP13", "sp13@acme.test");
        const attacker = yield* authSession;

        const landed = yield* continueWithSlack(attacker, SIGN_IN_WITH_SLACK);

        expect(landed).toContain("account_not_linked");
        expect(yield* sessionUserOf(attacker)).toBeNull();
        expect(yield* slackAccountsOf(victim.id)).toEqual([]);
        expect(yield* usersWith("sp13@acme.test")).toBe(1);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-13 a signed-in member links Slack explicitly and then signs in with it",
    () =>
      Effect.gen(function* () {
        const owner = yield* verifiedUser("sp13-link@acme.test");
        yield* slackUser("U0SP13LINK", "sp13-link@acme.test");

        yield* continueWithSlack(owner.session, LINK_SLACK);
        const later = yield* authSession;
        yield* continueWithSlack(later, SIGN_IN_WITH_SLACK);

        expect(yield* slackAccountsOf(owner.id)).toEqual([
          { accountId: "U0SP13LINK" },
        ]);
        expect(yield* sessionUserOf(later)).toBe(owner.id);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "SP-07 a Slack guest gets their own workspace, not the team's",
    () => firstUseAs("sp07", { isGuest: true })
  );

  it.effect("a deactivated Slack member cannot auto-join the team", () =>
    firstUseAs("revoked", { isDeleted: true })
  );

  it.effect(
    "SP-06 a roster ID from another team cannot auto-join the workspace",
    () =>
      Effect.gen(function* () {
        const team = yield* connectedTeam("sp06");
        const { id, call } = yield* signedInWithSlack(
          "sp06",
          teammate("sp06"),
          "T0OTHER"
        );

        expect((yield* call("/v1/access")).status).toBe(204);
        ownsSeparateWorkspace(yield* membershipsOf(id), team.organizationId);
      }).pipe(Effect.scoped)
  );
});
