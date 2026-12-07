import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  member,
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
} from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness } from "../api-client";
import { joined, owned, post } from "./membership-harness";

const ROUNDS = 4;

const seedGrant = (userId: string, organizationId: string, id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const at = new Date();
      await db
        .insert(oauthClient)
        .values({ id, clientId: id, redirectUris: ["https://app.test/cb"] });
      const grant = { clientId: id, userId, referenceId: organizationId };
      await db
        .insert(oauthConsent)
        .values({ id, ...grant, scopes: ["mcp"], createdAt: at });
      await db.insert(oauthRefreshToken).values({
        id: `rt_${id}`,
        token: `rt_${id}`,
        ...grant,
        scopes: ["mcp"],
      });
      await db.insert(oauthAccessToken).values({
        id: `at_${id}`,
        token: `at_${id}`,
        refreshId: `rt_${id}`,
        ...grant,
        scopes: ["mcp"],
      });
    })
  );

const grantsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      Promise.all([
        db
          .select({ id: oauthConsent.id })
          .from(oauthConsent)
          .where(eq(oauthConsent.userId, userId)),
        db
          .select({ id: oauthRefreshToken.id })
          .from(oauthRefreshToken)
          .where(eq(oauthRefreshToken.userId, userId)),
        db
          .select({ id: oauthAccessToken.id })
          .from(oauthAccessToken)
          .where(eq(oauthAccessToken.userId, userId)),
      ]).then((tables) => tables.map((rows) => rows.map((row) => row.id)))
    )
  );

const ownersOf = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.role, "owner")
          )
        )
        .then((rows) => rows.length)
    )
  );

const memberIdOf = (organizationId: string, userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: member.id })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.userId, userId)
          )
        )
        .then(([row]) => row?.id ?? "")
    )
  );

const twoOwners = (round: number, label: string) =>
  Effect.gen(function* () {
    const boss = yield* owned(`boss${round}@${label}.test`);
    const co = yield* joined(
      boss.organizationId,
      `co${round}@${label}.test`,
      "owner"
    );
    yield* joined(boss.organizationId, `mem${round}@${label}.test`, "member");
    return { boss, co, organizationId: boss.organizationId };
  });

it.live(ApiHarness, 90_000)("member removal", (it) => {
  it.effect("a removed member's OAuth apps and tokens for that org end", () =>
    Effect.gen(function* () {
      const boss = yield* owned("boss@grants.test");
      const leaver = yield* joined(
        boss.organizationId,
        "lee@grants.test",
        "member"
      );
      yield* seedGrant(leaver.userId, boss.organizationId, "cl_here");
      yield* seedGrant(leaver.userId, "org_elsewhere", "cl_elsewhere");

      const removal = yield* post(
        boss.session,
        "/api/auth/organization/remove-member",
        {
          memberIdOrEmail: leaver.memberId,
          organizationId: boss.organizationId,
        }
      );

      expect(removal.status).toBe(200);
      expect(yield* grantsOf(leaver.userId)).toEqual([
        ["cl_elsewhere"],
        ["rt_cl_elsewhere"],
        ["at_cl_elsewhere"],
      ]);
    })
  );

  it.effect("two owners leaving at once never leave the org ownerless", () =>
    Effect.forEach(
      Array.from({ length: ROUNDS }, (_, round) => round),
      (round) =>
        Effect.gen(function* () {
          const { boss, co, organizationId } = yield* twoOwners(round, "leave");
          const left = yield* Effect.all(
            [boss, co].map(({ session }) =>
              post(session, "/api/auth/organization/leave", { organizationId })
            ),
            { concurrency: "unbounded" }
          );
          expect(left.filter(({ status }) => status === 200).length).toBe(1);
          expect(yield* ownersOf(organizationId)).toBe(1);
        })
    )
  );

  it.effect("two owners demoting each other at once keep one owner", () =>
    Effect.forEach(
      Array.from({ length: ROUNDS }, (_, round) => round),
      (round) =>
        Effect.gen(function* () {
          const { boss, co, organizationId } = yield* twoOwners(
            round,
            "demote"
          );
          const bossMemberId = yield* memberIdOf(organizationId, boss.userId);
          const demote = (session: typeof boss.session, memberId: string) =>
            post(session, "/api/auth/organization/update-member-role", {
              memberId,
              role: "admin",
              organizationId,
            });
          yield* Effect.all(
            [
              demote(boss.session, co.memberId),
              demote(co.session, bossMemberId),
            ],
            { concurrency: "unbounded" }
          );
          expect(yield* ownersOf(organizationId)).toBeGreaterThanOrEqual(1);
        })
    )
  );
});
