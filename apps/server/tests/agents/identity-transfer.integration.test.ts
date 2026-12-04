import { expect } from "bun:test";
import {
  AgentIdentities,
  AgentIdentitiesLive,
} from "@avazal/auth/repositories/agent-identities";
import { transferOrgIdentities } from "@avazal/auth/repositories/identity-transfer";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { agentIdentity, member } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

const seedIdentity = (
  organizationId: string,
  ownerUserId: string,
  handle: string,
  scope: "personal" | "org"
) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(agentIdentity).values({
        id: `agid_${organizationId}_${handle}`,
        organizationId,
        ownerUserId,
        name: handle,
        handle,
        picture: `p_${organizationId}_${handle}`,
        permissions: [],
        reach: { _tag: "Owner" },
        audience: scope === "org" ? "org" : "owner",
        scope,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      })
    )
  );

const ownersIn = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          handle: agentIdentity.handle,
          owner: agentIdentity.ownerUserId,
        })
        .from(agentIdentity)
        .where(eq(agentIdentity.organizationId, organizationId))
        .orderBy(agentIdentity.handle)
    )
  );

const transfersOf = (organizationId: string, userId: string) =>
  Effect.flatMap(AgentIdentities, (identities) =>
    identities.ownedBy({ organizationId, userId })
  ).pipe(
    Effect.map((owned) =>
      owned.map(({ handle, transfer }) => ({ handle, transfer }))
    )
  );

const TestLayer = AgentIdentitiesLive.pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const promote = (userId: string, joinedAt: number) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .update(member)
        .set({ role: "admin", createdAt: new Date(joinedAt) })
        .where(eq(member.userId, userId))
    )
  );

const seedTeam = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const { organizationId } = owner;
    const leaving = yield* seedMember(organizationId, `${slug}leaving`);
    const elder = yield* seedMember(organizationId, `${slug}elder`);
    const actor = yield* seedMember(organizationId, `${slug}actor`);
    const plain = yield* seedMember(organizationId, `${slug}plain`);
    yield* Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .update(member)
          .set({ createdAt: new Date(5000) })
          .where(eq(member.userId, owner.userId))
      )
    );
    yield* promote(elder.userId, 1000);
    yield* promote(actor.userId, 2000);
    yield* seedIdentity(organizationId, leaving.userId, "shared", "org");
    yield* seedIdentity(organizationId, leaving.userId, "mine", "personal");
    yield* seedIdentity(organizationId, plain.userId, "other", "org");
    return { organizationId, leaving, elder, actor, plain };
  });

it.effect(
  "org identities move to the admin who removed their owner, personal ones stay for deletion",
  () =>
    Effect.gen(function* () {
      const team = yield* seedTeam("transferactor");
      const moved = yield* transferOrgIdentities(
        { organizationId: team.organizationId, userId: team.leaving.userId },
        team.actor.userId
      );
      expect<readonly string[]>(moved).toEqual([
        `agid_${team.organizationId}_shared`,
      ]);
      expect(yield* ownersIn(team.organizationId)).toEqual([
        { handle: "mine", owner: team.leaving.userId },
        { handle: "other", owner: team.plain.userId },
        { handle: "shared", owner: team.actor.userId },
      ]);
      expect(
        yield* transfersOf(team.organizationId, team.actor.userId)
      ).toMatchObject([
        {
          handle: "shared",
          transfer: { fromName: "transferactorleaving", byNewOwner: true },
        },
      ]);
      expect(
        yield* transfersOf(team.organizationId, team.leaving.userId)
      ).toEqual([{ handle: "mine", transfer: null }]);
    }).pipe(Effect.provide(TestLayer))
);

it.effect("with no admin actor, org identities move to the oldest admin", () =>
  Effect.gen(function* () {
    const team = yield* seedTeam("transferelder");
    yield* transferOrgIdentities(
      { organizationId: team.organizationId, userId: team.leaving.userId },
      team.plain.userId
    );
    expect(
      (yield* ownersIn(team.organizationId)).find(
        (row) => row.handle === "shared"
      )?.owner
    ).toBe(team.elder.userId);
    expect(
      yield* transfersOf(team.organizationId, team.elder.userId)
    ).toMatchObject([
      {
        handle: "shared",
        transfer: { fromName: "transferelderleaving", byNewOwner: false },
      },
    ]);
    const unattended = yield* seedTeam("transfernobody");
    yield* transferOrgIdentities(
      {
        organizationId: unattended.organizationId,
        userId: unattended.leaving.userId,
      },
      null
    );
    expect(
      (yield* ownersIn(unattended.organizationId)).find(
        (row) => row.handle === "shared"
      )?.owner
    ).toBe(unattended.elder.userId);
  }).pipe(Effect.provide(TestLayer))
);
