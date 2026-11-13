import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { agentCredential } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { HarnessKeys } from "../src/repositories/harness-keys";
import {
  AgentsTestLive,
  connectFake,
  FAKE_KEY,
  tenancy,
} from "./support/agents-test-live";

const failed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.map(Effect.option(effect), Option.isNone);

it.live(AgentsTestLive)("harness keys", (it) => {
  it.effect("shows a personal key only to its owner", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("keys-personal");
      const keys = yield* HarnessKeys;
      const connected = yield* connectFake(alice);
      expect(connected.harness).toBe("fake");
      expect(connected.mine).toBe(true);
      expect((yield* keys.list(alice)).map(({ id }) => id)).toEqual([
        connected.id,
      ]);
      expect(yield* keys.list(bob)).toEqual([]);
      expect(yield* keys.list(carol)).toEqual([]);
      expect(yield* failed(keys.usable(bob, connected.id))).toBe(true);
    })
  );

  it.effect("shows a shared key to the org but not to other orgs", () =>
    Effect.gen(function* () {
      const { alice, bob, carol } = yield* tenancy("keys-shared");
      const keys = yield* HarnessKeys;
      const connected = yield* connectFake(alice, true);
      const [seen] = yield* keys.list(bob);
      expect(seen?.id).toBe(connected.id);
      expect(seen?.mine).toBe(false);
      expect(yield* keys.list(carol)).toEqual([]);
      yield* keys.usable(bob, connected.id);
      expect(yield* failed(keys.usable(carol, connected.id))).toBe(true);
    })
  );

  it.effect("stores the secret sealed and opens it for its org only", () =>
    Effect.gen(function* () {
      const { alice, carol } = yield* tenancy("keys-sealed");
      const keys = yield* HarnessKeys;
      const db = yield* Database;
      const connected = yield* connectFake(alice);
      const [stored] = yield* Effect.promise(() =>
        db.select().from(agentCredential)
      );
      const raw = Buffer.from(stored?.secret as Uint8Array).toString("latin1");
      expect(raw).not.toContain(FAKE_KEY);
      expect(connected.hint).toBe("••••_123");
      expect(
        Option.isSome(yield* keys.open(alice.organizationId, connected.id))
      ).toBe(true);
      expect(
        Option.isNone(yield* keys.open(carol.organizationId, connected.id))
      ).toBe(true);
    })
  );

  it.effect("lets only the owner remove a key", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("keys-remove");
      const keys = yield* HarnessKeys;
      const connected = yield* connectFake(alice, true);
      expect(yield* failed(keys.remove(bob, connected.id))).toBe(true);
      yield* keys.remove(alice, connected.id);
      expect(yield* keys.list(alice)).toEqual([]);
    })
  );

  it.effect("rejects an unrecognised key", () =>
    Effect.gen(function* () {
      const { alice } = yield* tenancy("keys-unknown");
      const keys = yield* HarnessKeys;
      const error = yield* Effect.flip(
        keys.connect(alice, { key: "nope_not_a_vendor_key", shared: false })
      );
      expect(error._tag).toBe("KeyNotRecognised");
    })
  );
});
