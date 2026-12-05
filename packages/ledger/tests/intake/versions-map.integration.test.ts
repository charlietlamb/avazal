import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { Door } from "../../src/intake/door";
import { IntakeLimits } from "../../src/intake/intake-limits";
import { MapJob, MapJobLive } from "../../src/intake/map-job";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { quarantineBatch } from "../../src/intake/versions/batch-change";
import {
  genericSource,
  intakeLayer,
  nowMillis,
  signed,
} from "../support/test-intake";
import { execute, rows } from "../support/test-store";

const RUN = Date.now().toString(36);

const mapping = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

const receive = (source: string, sha: string, id: string) =>
  Effect.flatMap(nowMillis, (now) =>
    Effect.flatMap(Door, (door) =>
      door.receive(
        source,
        signed({ service: "api", items: [{ id: "d1", sha }] }, id, now)
      )
    )
  );

const drain = Effect.flatMap(MapJob, (job) => job.runOnce);

const remap = (org: string, source: string, changes: object) =>
  Effect.flatMap(IntakeStore, (store) =>
    store.remap(org, source, { ...mapping, ...changes })
  ).pipe(Effect.map(Option.getOrThrow));

const quarantine = (org: string, batch: string) =>
  Effect.flatMap(LedgerDatabase, (db) => quarantineBatch(db, org, batch)).pipe(
    Effect.orDie
  );

const states = (org: string) =>
  rows<{ state: string; replay: boolean }>(
    sql`select state, replay_of is not null as replay from ledger.deliveries where org_id = ${org} order by received_at, replay_of nulls first`
  );

const currents = (org: string) =>
  rows<{ logical_id: string; event_id: string }>(
    sql`select logical_id, event_id from ledger.current_versions where org_id = ${org} and until_seq is null and logical_id not like '%:batch:%' order by logical_id`
  );

const producedBy = (org: string) =>
  Effect.map(
    rows<{ event_ids: string[] | null }>(
      sql`select event_ids from ledger.deliveries where org_id = ${org} order by received_at, replay_of nulls first, id`
    ),
    (found) => found.map(({ event_ids }) => event_ids ?? [])
  );

it.live(intakeLayer)("versions through the map job", (test) => {
  test.effect(
    "a live delivery that conflicts with a batch-only version is held, and quarantining the batch re-pends and promotes it",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_hold_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "aaa", "msg_1");
        yield* drain;
        const batch = yield* remap(org, source, {
          version: "v2",
          title: "Shipped {$.sha}",
        });
        yield* drain;
        yield* receive(source, "ccc", "msg_2");
        yield* drain;
        expect(yield* states(org)).toEqual([
          { state: "done", replay: false },
          { state: "done", replay: true },
          { state: "held", replay: false },
        ]);
        expect(
          yield* rows<{ slot: string }>(
            sql`select slot from ledger.delivery_events where org_id = ${org} and slot like 'held:%'`
          )
        ).toHaveLength(1);

        yield* quarantine(org, batch);
        expect((yield* states(org)).map(({ state }) => state)).toEqual([
          "done",
          "done",
          "pending",
        ]);
        yield* drain;
        expect((yield* states(org)).map(({ state }) => state)).toEqual([
          "done",
          "done",
          "done",
        ]);
        const [, , promoted] = yield* producedBy(org);
        expect((yield* currents(org)).map(({ event_id }) => event_id)).toEqual(
          promoted ?? []
        );
      })
  );

  test.effect(
    "a held delivery on its final attempt is re-pended with fresh attempts on quarantine, then claimed and processed",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_final_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "aaa", "msg_f1");
        yield* drain;
        const batch = yield* remap(org, source, {
          version: "v2",
          title: "Shipped {$.sha}",
        });
        yield* drain;
        yield* receive(source, "ccc", "msg_f2");
        yield* drain;
        const { maxAttempts } = yield* IntakeLimits;
        yield* execute(
          sql`update ledger.deliveries set attempts = ${maxAttempts} where org_id = ${org} and state = 'held'`
        );

        yield* quarantine(org, batch);
        expect(
          yield* rows<{ state: string; attempts: number }>(
            sql`select state, attempts from ledger.deliveries where org_id = ${org} and replay_of is null order by received_at desc limit 1`
          )
        ).toEqual([{ state: "pending", attempts: 0 }]);
        yield* drain;
        expect((yield* states(org)).map(({ state }) => state)).toEqual([
          "done",
          "done",
          "done",
        ]);
      })
  );

  test.effect(
    "an older corrective remap cannot replace a newer correction even if it runs last",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_order_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "aaa", "msg_order");
        yield* drain;
        const older = yield* remap(org, source, {
          version: "v2",
          title: "Old {$.sha}",
        });
        yield* execute(
          sql`update ledger.deliveries set state = 'leased', lease_until = 'infinity' where org_id = ${org} and batch_id = ${older}`
        );
        const newer = yield* remap(org, source, {
          version: "v3",
          title: "New {$.sha}",
        });
        yield* drain;
        const newest = yield* currents(org);
        const [corrected] = yield* rows<{ event_ids: string[] }>(
          sql`select event_ids from ledger.deliveries where org_id = ${org} and batch_id = ${newer}`
        );
        expect(newest.map(({ event_id }) => event_id)).toEqual(
          corrected?.event_ids
        );
        yield* execute(
          sql`update ledger.deliveries set state = 'pending', lease_until = null where org_id = ${org} and batch_id = ${older}`
        );
        yield* drain;
        expect(yield* currents(org)).toEqual(newest);
        expect(
          yield* rows(
            sql`select reason from ledger.deliveries where org_id = ${org} and batch_id = ${older}`
          )
        ).toEqual([{ reason: "conflict" }]);
      })
  );

  test.effect(
    "corrective replay cannot replace a current version backed by a different delivery",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_origin_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "winner", "msg_winner");
        yield* drain;
        yield* receive(source, "loser", "msg_loser");
        yield* drain;
        const batch = yield* remap(org, source, {
          version: "v2",
          title: "Corrected {$.sha}",
        });
        yield* drain;
        const results = yield* rows<{
          reason: string | null;
          event_ids: string[];
          receive_reason: string | null;
        }>(sql`
          select d.reason, d.event_ids, original.reason as receive_reason
          from ledger.deliveries d join ledger.deliveries original on original.org_id = d.org_id and original.id = d.replay_of
          where d.org_id = ${org} and d.batch_id = ${batch}
          order by original.reason nulls first`);
        const [winner, loser] = results;
        expect(winner?.reason).toBeNull();
        expect(loser).toEqual({
          reason: "conflict",
          event_ids: [],
          receive_reason: "conflict",
        });
        expect((yield* currents(org)).map(({ event_id }) => event_id)).toEqual(
          winner?.event_ids
        );
      })
  );

  test.effect(
    "successive keyless corrections reuse the slot first mapped by a replay",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_keyless_${RUN}`;
        const { eventKey: _, ...keyless } = mapping;
        const source = yield* genericSource(org, {
          mapping: { ...keyless, each: "$.missing" },
        });
        yield* receive(source, "abc", "msg_keyless");
        yield* drain;
        expect(yield* currents(org)).toEqual([]);

        const store = yield* IntakeStore;
        yield* store.remap(org, source, { ...keyless, version: "v2" });
        yield* drain;
        const [first] = yield* currents(org);
        expect(first).toBeDefined();

        yield* store.remap(org, source, {
          ...keyless,
          version: "v3",
          title: "Fixed {$.sha}",
        });
        yield* drain;
        const final = yield* currents(org);
        expect(final.map(({ logical_id }) => logical_id)).toEqual([
          first?.logical_id,
        ]);
        expect(final[0]?.event_id).not.toBe(first?.event_id);
      })
  );

  test.effect(
    "a quarantine during slot lookup cannot revive the wrong key",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_quarantine_slot_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "abc", "msg_slot");
        yield* drain;
        const wrong = yield* remap(org, source, {
          version: "v2",
          eventKey: "wrong:{$.id}",
        });
        yield* drain;
        const { eventKey: _, ...keyless } = mapping;
        const store = yield* IntakeStore;
        yield* store.remap(org, source, {
          ...keyless,
          version: "v3",
          title: "Fixed {$.sha}",
        });

        const quarantineWrong = quarantine(org, wrong);
        const context =
          yield* Effect.context<
            Effect.Effect.Context<typeof quarantineWrong>
          >();
        const racingStore = Layer.succeed(
          IntakeStore,
          IntakeStore.of({
            ...store,
            slots: (orgId, deliveryId) =>
              store
                .slots(orgId, deliveryId)
                .pipe(
                  Effect.tap(() =>
                    quarantineWrong.pipe(Effect.provide(context))
                  )
                ),
          })
        );
        yield* drain.pipe(
          Effect.provide(MapJobLive.pipe(Layer.provide(racingStore)))
        );

        expect(
          (yield* currents(org)).map(({ logical_id }) => logical_id)
        ).toEqual([`${source}:deploy:d1`]);
        expect((yield* states(org)).map(({ state }) => state)).toContain(
          "pending"
        );
        yield* drain;
        const current = yield* currents(org);
        expect(current.map(({ logical_id }) => logical_id)).toEqual([
          `${source}:deploy:d1`,
        ]);
        expect((yield* producedBy(org)).slice(1).flat()).toContain(
          current[0]?.event_id
        );
      })
  );

  test.effect("duplicate output slots fail without writing events", () =>
    Effect.gen(function* () {
      const org = `org_vmap_duplicate_slots_${RUN}`;
      const source = yield* genericSource(org, { mapping });
      const now = yield* nowMillis;
      const door = yield* Door;
      yield* door.receive(
        source,
        signed(
          {
            service: "api",
            items: [
              { id: "same", sha: "one" },
              { id: "same", sha: "two" },
            ],
          },
          "msg_duplicate_slots",
          now
        )
      );
      yield* drain;
      expect(yield* currents(org)).toEqual([]);
      expect(
        yield* rows(
          sql`select state, reason from ledger.deliveries where org_id = ${org}`
        )
      ).toEqual([{ state: "failed", reason: "mapping" }]);
    })
  );

  test.effect(
    "a corrected mapping that changes an explicit event key leaves neither the wrong-key nor the old version current",
    () =>
      Effect.gen(function* () {
        const org = `org_vmap_key_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        yield* receive(source, "aaa", "msg_k");
        yield* drain;
        const wrong = yield* remap(org, source, {
          version: "v2",
          eventKey: "oops:{$.id}",
        });
        yield* drain;
        expect((yield* currents(org)).map((row) => row.logical_id)).toEqual([
          `${source}:deploy:d1`,
          `${source}:oops:d1`,
        ]);
        yield* quarantine(org, wrong);
        const fixedBatch = yield* remap(org, source, {
          version: "v3",
          title: "Fixed {$.sha}",
        });
        yield* drain;
        const [fixed] = yield* rows<{ event_ids: string[] }>(
          sql`select event_ids from ledger.deliveries where org_id = ${org} and batch_id = ${fixedBatch}`
        );
        expect(
          (yield* currents(org)).map(({ logical_id, event_id }) => [
            logical_id,
            event_id,
          ])
        ).toEqual([[`${source}:deploy:d1`, ...(fixed?.event_ids ?? [])]]);
        expect(
          yield* rows<{ n: number }>(
            sql`select count(*)::int as n from (select logical_id from ledger.current_versions where org_id = ${org} and until_seq is null group by logical_id having count(*) > 1) x`
          )
        ).toEqual([{ n: 0 }]);
      })
  );
});
