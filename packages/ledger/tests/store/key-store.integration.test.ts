import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Duration, Effect, Layer, Option, Schema, TestClock } from "effect";
import { KeyNotFound } from "../../src/schema/key-errors";
import { KeyId } from "../../src/schema/keys";
import { KeyStore } from "../../src/store/keys/key-store";
import { KeyStoreLive } from "../../src/store/keys/key-store-live";
import { TestLedger } from "../support/test-ledger";
import { rows } from "../support/test-store";

const layer = KeyStoreLive.pipe(Layer.provideMerge(TestLedger));

const input = { name: "ci", scopes: ["ledger:read"] as const };

it.layer(layer)("key store", (test) => {
  test.effect("verifies a created api key and a created run key", () =>
    Effect.gen(function* () {
      const store = yield* KeyStore;
      const api = yield* store.create("org_k1", "per_a", "api", {
        ...input,
        scopes: ["ledger:read", "links:decide"],
      });
      const run = yield* store.create("org_k1", "per_a", "run", input);

      expect(api.secret.startsWith("avl_")).toBe(true);
      expect(run.secret.startsWith("avr_")).toBe(true);
      expect(api.key.prefix).toBe(api.secret.slice(0, 12));
      expect(yield* store.verify(api.secret)).toEqual(
        Option.some({
          orgId: "org_k1",
          id: api.key.id,
          kind: "api",
          scopes: ["ledger:read", "links:decide"],
          createdBy: "per_a",
          createdAt: api.key.createdAt,
        })
      );
      expect(
        Option.map(yield* store.verify(run.secret), (v) => v.kind)
      ).toEqual(Option.some("run"));
    })
  );

  test.effect("never stores the secret and records last use on verify", () =>
    Effect.gen(function* () {
      const store = yield* KeyStore;
      const created = yield* store.create("org_k2", "per_a", "api", input);
      yield* TestClock.adjust(Duration.minutes(5));
      yield* store.verify(created.secret);
      const [stored] = yield* rows<{ hash: Buffer; last: string }>(
        sql`select hash, (last_used_at at time zone 'UTC')::text as last from ledger.keys where id = ${created.key.id}`
      );
      expect(stored?.hash.length).toBe(32);
      expect(stored?.hash.toString("utf8")).not.toContain(created.secret);
      expect(stored?.last).toContain("00:05:00");
    })
  );

  test.effect(
    "rejects unknown prefixes, unknown secrets and tampered secrets",
    () =>
      Effect.gen(function* () {
        const store = yield* KeyStore;
        const created = yield* store.create("org_k3", "per_a", "api", input);
        expect(yield* store.verify("xyz_abc")).toEqual(Option.none());
        expect(yield* store.verify("avl_unknown")).toEqual(Option.none());
        expect(yield* store.verify(`${created.secret}x`)).toEqual(
          Option.none()
        );
      })
  );

  test.effect("rejects expired keys", () =>
    Effect.gen(function* () {
      const store = yield* KeyStore;
      const created = yield* store.create("org_k4", "per_a", "api", {
        ...input,
        expiresInDays: 1,
      });
      expect(Option.isSome(yield* store.verify(created.secret))).toBe(true);
      yield* TestClock.adjust(Duration.days(2));
      expect(yield* store.verify(created.secret)).toEqual(Option.none());
    })
  );

  test.effect(
    "revokes only the creator's own key and hides it afterwards",
    () =>
      Effect.gen(function* () {
        const store = yield* KeyStore;
        const created = yield* store.create("org_k5", "per_a", "api", input);
        const id = created.key.id;

        for (const [org, person] of [
          ["org_other", "per_a"],
          ["org_k5", "per_b"],
        ] as const) {
          const denied = yield* Effect.flip(store.revoke(org, person, id));
          expect(denied).toBeInstanceOf(KeyNotFound);
        }
        expect(Option.isSome(yield* store.verify(created.secret))).toBe(true);

        expect((yield* store.revoke("org_k5", "per_a", id)).id).toBe(id);
        expect(yield* store.verify(created.secret)).toEqual(Option.none());
        expect(yield* store.list("org_k5", "per_a")).toEqual([]);
        expect(
          yield* Effect.flip(store.revoke("org_k5", "per_a", id))
        ).toBeInstanceOf(KeyNotFound);
      })
  );

  test.effect(
    "lists the creator's api keys newest first, without run keys",
    () =>
      Effect.gen(function* () {
        const store = yield* KeyStore;
        const first = yield* store.create("org_k6", "per_a", "api", input);
        yield* TestClock.adjust(Duration.seconds(1));
        const second = yield* store.create("org_k6", "per_a", "api", input);
        yield* store.create("org_k6", "per_a", "run", input);
        yield* store.create("org_k6", "per_b", "api", input);
        yield* store.create("org_other6", "per_a", "api", input);

        const listed = yield* store.list("org_k6", "per_a");
        expect(listed.map((key) => key.id)).toEqual([
          second.key.id,
          first.key.id,
        ]);
        expect(Schema.is(KeyId)(listed[0]?.id)).toBe(true);
      })
  );
});
