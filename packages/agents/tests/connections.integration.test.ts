import { expect } from "bun:test";
import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentConnection } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { Connections } from "../src/repositories/connections";
import {
  AgentsTestLive,
  connectFake,
  FAKE_KEY,
  tenancy,
} from "./support/agents-test-live";

const LegacyConnections = sealedTable(agentConnection, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  sealedAs: "agent_credentials",
  cells: { secret: Schema.String },
});

const failed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.map(Effect.option(effect), Option.isNone);

it.live(AgentsTestLive)("connections", (it) => {
  it.effect("shows a personal key only to its owner", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("keys-personal");
      const connections = yield* Connections;
      const connected = yield* connectFake(alice);
      expect(connected.harness).toBe("fake");
      expect(connected.mine).toBe(true);
      expect((yield* connections.list(alice)).map(({ id }) => id)).toEqual([
        connected.id,
      ]);
      expect(yield* connections.list(bob)).toEqual([]);
      expect(yield* connections.list(carol)).toEqual([]);
      expect(yield* failed(connections.resolve(bob, connected.id))).toBe(true);
    })
  );

  it.effect("shows a shared key to the org but not to other orgs", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("keys-shared");
      const connections = yield* Connections;
      const connected = yield* connectFake(alice, true);
      const [seen] = yield* connections.list(bob);
      expect(seen?.id).toBe(connected.id);
      expect(seen?.mine).toBe(false);
      expect(yield* connections.list(carol)).toEqual([]);
      yield* connections.resolve(bob, connected.id);
      expect(yield* failed(connections.resolve(carol, connected.id))).toBe(
        true
      );
    })
  );

  it.effect("stores the secret sealed and opens it for its org only", () =>
    Effect.gen(function* () {
      const { alice, carol } = yield* tenancy("keys-sealed");
      const connections = yield* Connections;
      const db = yield* Database;
      const connected = yield* connectFake(alice);
      const [stored] = yield* Effect.promise(() =>
        db.select().from(agentConnection)
      );
      const raw = Buffer.from(stored?.secret as Uint8Array).toString("latin1");
      expect(raw).not.toContain(FAKE_KEY);
      expect(connected.access).toEqual({ _tag: "Key", hint: "••••_123" });
      expect(
        Option.isSome(
          yield* connections.open(alice.organizationId, connected.id)
        )
      ).toBe(true);
      expect(
        Option.isNone(
          yield* connections.open(carol.organizationId, connected.id)
        )
      ).toBe(true);
    })
  );

  it.effect("reads a key sealed before connections as a Key secret", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("keys-legacy");
      const connections = yield* Connections;
      const sealed = yield* SealedTables;
      const db = yield* Database;
      const connected = yield* connectFake(alice);
      const [stored] = yield* Effect.promise(() =>
        db
          .select()
          .from(agentConnection)
          .where(eq(agentConnection.id, connected.id))
      );
      if (stored === undefined) {
        return yield* Effect.die(new Error("no connection row"));
      }
      const [legacy] = yield* sealed.seal(LegacyConnections, [
        { ...stored, secret: FAKE_KEY },
      ]);
      yield* Effect.promise(() =>
        db
          .update(agentConnection)
          .set({ secret: legacy?.secret })
          .where(eq(agentConnection.id, connected.id))
      );
      const opened = yield* connections.resolve(alice, connected.id);
      expect(opened.connection.access).toEqual({
        _tag: "Key",
        hint: "••••_123",
      });
      expect(yield* opened.client.probe).toBeDefined();
    })
  );

  it.effect("lets only the owner remove a key", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("keys-remove");
      const connections = yield* Connections;
      const connected = yield* connectFake(alice, true);
      expect(yield* failed(connections.remove(bob, connected.id))).toBe(true);
      yield* connections.remove(alice, connected.id);
      expect(yield* connections.list(alice)).toEqual([]);
    })
  );

  it.effect("rejects an unrecognised key", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("keys-unknown");
      const connections = yield* Connections;
      const error = yield* Effect.flip(
        connections.connect(alice, {
          _tag: "PasteKey",
          key: "nope_not_a_vendor_key",
          shared: false,
        })
      );
      expect(error._tag).toBe("KeyNotRecognised");
    })
  );
});
