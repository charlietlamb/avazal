import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { linearConnection } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Redacted } from "effect";
import {
  LinearConnections,
  LinearConnectionsLive,
} from "../src/repositories/linear-connections";
import { linearTestLayer } from "./linear-test-layer";

const ConnectionsTestLive = LinearConnectionsLive.pipe(
  Layer.provideMerge(linearTestLayer({ expiresIn: 60 })),
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const connect = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* LinearFake;
    const connections = yield* LinearConnections;
    const owner = yield* seedOrganization(slug);
    const linked = (organizationId: string) =>
      connections.connect({
        organizationId,
        userId: owner.userId,
        code: fake.grantCode(),
        redirectUri: "http://cb",
      });
    const workspace = yield* Effect.acquireRelease(
      linked(owner.organizationId),
      ({ id }) => connections.forget(id)
    );
    return { fake, connections, owner, workspace, linked };
  });

const rowOf = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(linearConnection)
        .where(eq(linearConnection.organizationId, organizationId))
    )
  );

it.live(ConnectionsTestLive)("Linear connections", (it) => {
  it.effect("seals tokens and rotates them before they expire", () =>
    Effect.gen(function* () {
      const { connections, owner, workspace, fake } =
        yield* connect("linear-rotate");
      expect(workspace).toEqual(fake.workspace);
      const [row] = yield* rowOf(owner.organizationId);
      expect(JSON.stringify(row)).not.toContain("fake-linear-access");
      expect(JSON.stringify(row)).not.toContain("fake-linear-refresh");

      const first = yield* connections.access(owner.organizationId);
      const second = yield* connections.access(owner.organizationId);
      const tokens = [first, second].map((access) =>
        Redacted.value(Option.getOrThrow(access).token)
      );
      expect(tokens[0]).not.toBe(tokens[1]);
      expect(
        Option.getOrThrow(yield* connections.workspace(owner.organizationId))
      ).toEqual(fake.workspace);
    }).pipe(Effect.scoped)
  );

  it.effect("concurrent refreshes share one rotation", () =>
    Effect.gen(function* () {
      const { connections, owner } = yield* connect("linear-race");
      const results = yield* Effect.all(
        Array.from({ length: 4 }, () =>
          connections.access(owner.organizationId)
        ),
        { concurrency: "unbounded" }
      );
      expect(results.every(Option.isSome)).toBe(true);
    }).pipe(Effect.scoped)
  );

  it.effect("a refused refresh token drops the connection", () =>
    Effect.gen(function* () {
      const { connections, owner, fake } = yield* connect("linear-refused");
      fake.revokeAll();
      expect(
        Option.isNone(yield* connections.access(owner.organizationId))
      ).toBe(true);
      expect(yield* rowOf(owner.organizationId)).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "disconnect and a Linear-side revoke both forget the workspace",
    () =>
      Effect.gen(function* () {
        const kept = yield* connect("linear-disconnect");
        yield* kept.connections.disconnect(kept.owner.organizationId);
        expect(yield* rowOf(kept.owner.organizationId)).toEqual([]);

        const revoked = yield* connect("linear-forget");
        yield* revoked.connections.forget(revoked.workspace.id);
        expect(yield* rowOf(revoked.owner.organizationId)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect("a Linear workspace belongs to one organization", () =>
    Effect.gen(function* () {
      const first = yield* connect("linear-first");
      const other = yield* seedOrganization("linear-second");
      const refused = yield* Effect.flip(first.linked(other.organizationId));
      expect(refused._tag).toBe("LinearAlreadyConnected");
      expect(yield* rowOf(other.organizationId)).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
