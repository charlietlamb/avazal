import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatMember, member } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack } from "../chat/chat-write-harness";
import { signedInWithSlack } from "./slack-signin-harness";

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
