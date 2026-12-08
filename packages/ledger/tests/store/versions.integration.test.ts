import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Exit } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import {
  quarantineBatch,
  reactivateBatch,
} from "../../src/intake/versions/batch-change";
import { TAIL_PAGE, tailPage } from "../../src/store/tail-repository";
import { visible, wholeOrg } from "../../src/store/visible";
import { live, note, replay } from "../support/notes";
import {
  append,
  execute,
  rows,
  seedSource,
  setSourceEnabled,
  storeLayer,
} from "../support/test-store";

const SOURCE = "src_versions";

type Written = Effect.Effect.Success<ReturnType<typeof append>>;

const idOf = (item: Written[number]) => ("event" in item ? item.event.id : "");

const tagsOf = (items: Written) => items.map(({ _tag }) => _tag);

const seedBatch = (org: string, id: string) =>
  execute(
    sql`insert into ledger.batches (org_id, id, source_id, kind, mapping_version, created_at) values (${org}, ${id}, ${SOURCE}, 'backfill', 'v1', now())`
  );

const seedDelivery = (
  org: string,
  id: string,
  batchId: string | null,
  state = "done"
) =>
  execute(
    sql`insert into ledger.deliveries (org_id, id, source_id, batch_id, key_scope, state, lease_token, lease_until, received_at) values (${org}, ${id}, ${SOURCE}, ${batchId}, 'scope', ${state}, ${state === "leased" ? "lease" : null}, ${state === "leased" ? new Date(Date.now() + 600_000) : null}, now())`
  );

const back = (org: string, eventId: string, deliveryId: string) =>
  execute(
    sql`insert into ledger.version_backing (org_id, event_id, delivery_id) values (${org}, ${eventId}, ${deliveryId})`
  );

const watermark = (org: string) =>
  Effect.map(
    rows<{ seq: number }>(
      sql`select seq::int as seq from ledger.watermarks where org_id = ${org}`
    ),
    ([row]) => row?.seq ?? 0
  );

const visibleIds = (org: string, asOfSeq: number) =>
  Effect.map(
    rows<{ id: string }>(
      sql`select e.id from ledger.events e where ${visible(wholeOrg(org), asOfSeq)} and e.type = 'note.added' order by e.seq`
    ),
    (found) => found.map(({ id }) => id)
  );

const visibleNow = (org: string) =>
  Effect.flatMap(watermark(org), (seq) => visibleIds(org, seq));

const openVersions = (org: string) =>
  Effect.map(
    rows<{ logical_id: string; n: number }>(
      sql`select logical_id, count(*)::int as n from ledger.current_versions where org_id = ${org} and until_seq is null group by logical_id`
    ),
    (found) => found.filter(({ n }) => n !== 1)
  );

const withDb = <A, E, R>(
  run: (db: typeof LedgerDatabase.Service) => Effect.Effect<A, E, R>
) => Effect.flatMap(LedgerDatabase, run);

const quarantine = (org: string, batch: string) =>
  withDb((db) => quarantineBatch(db, org, batch)).pipe(Effect.orDie);

const reactivate = (org: string, batch: string) =>
  withDb((db) => reactivateBatch(db, org, batch)).pipe(Effect.orDie);

const deliveryState = (org: string, id: string) =>
  Effect.map(
    rows<{ state: string }>(
      sql`select state from ledger.deliveries where org_id = ${org} and id = ${id}`
    ),
    ([row]) => row?.state
  );

const eventCount = (org: string) =>
  Effect.map(
    rows<{ n: number }>(
      sql`select count(*)::int as n from ledger.events where org_id = ${org} and type = 'note.added'`
    ),
    ([row]) => row?.n
  );

it.live(storeLayer())("versions on append and reads", (test) => {
  test.effect(
    "a rejected batch control event fails with its reason and rolls back",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_erased_batch_control";
        const batchId = "bat_erased";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, batchId);
        yield* execute(
          sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
            select org_id, 'source', id, generation, id, now() from ledger.sources where org_id = ${org} and id = ${SOURCE}`
        );

        const failure = yield* Effect.flip(
          withDb((db) => quarantineBatch(db, org, batchId))
        );

        expect(failure).toMatchObject({
          _tag: "BatchEventRejected",
          action: "quarantined",
          batchId,
          reason: "erased",
        });
        expect(
          yield* rows(
            sql`select seq from ledger.watermarks where org_id = ${org}`
          )
        ).toEqual([]);
        expect(
          yield* rows(sql`select id from ledger.events where org_id = ${org}`)
        ).toEqual([]);
      })
  );

  test.effect(
    "a live event, then a replay of its delivery: one visible version, the corrected one",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_replay";
        yield* seedSource(org, SOURCE);
        const logicalId = `${SOURCE}:replayed`;
        const [first] = yield* append(
          org,
          live(SOURCE, [note("v", { logicalId, title: "wrong" })])
        );
        const pinned = yield* watermark(org);
        const [corrected] = yield* append(
          org,
          replay(SOURCE, [
            note("v", {
              logicalId,
              title: "right",
              expects: first ? idOf(first) : null,
            }),
          ])
        );
        expect(yield* visibleNow(org)).toEqual([
          corrected ? idOf(corrected) : "",
        ]);
        expect(yield* visibleIds(org, pinned)).toEqual([
          first ? idOf(first) : "",
        ]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect("a live Slack edit lands as its own event, not a conflict", () =>
    Effect.gen(function* () {
      const org = "org_versions_edit";
      yield* seedSource(org, SOURCE);
      const post = yield* append(
        org,
        live(SOURCE, [note("post", { logicalId: `${SOURCE}:C1:100.1` })])
      );
      const edit = yield* append(
        org,
        live(SOURCE, [
          note("post", {
            logicalId: `${SOURCE}:C1:100.1:edit:100.9`,
            title: "edited",
          }),
        ])
      );
      expect(tagsOf([...post, ...edit])).toEqual(["created", "created"]);
      expect(yield* visibleNow(org)).toHaveLength(2);
    })
  );

  test.effect(
    "a GitHub merge read by a backfill and by a live webhook is one logical id",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_merge";
        yield* seedSource(org, SOURCE);
        const merged = note("merge", {
          logicalId: `${SOURCE}:pr:acme/app:7:merged:abc123`,
        });
        const backfilled = yield* append(org, replay(SOURCE, [merged]));
        const webhook = yield* append(org, live(SOURCE, [merged]));
        expect(tagsOf([...backfilled, ...webhook])).toEqual([
          "created",
          "duplicate",
        ]);
        expect(yield* eventCount(org)).toBe(1);
        expect(yield* visibleNow(org)).toHaveLength(1);
      })
  );

  test.effect(
    "a backfill overlapping live intake, then quarantine and replay with a fixed mapping: no duplicates and no losses, including live deliveries that deduped or conflicted against the batch",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_overlap";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_bad");
        const [shared, contested, only] = ["shared", "contested", "only"].map(
          (name) => `${SOURCE}:${name}`
        ) as [string, string, string];
        yield* seedDelivery(org, "del_live_shared", null);
        yield* seedDelivery(org, "del_bad_shared", "bat_bad");
        yield* seedDelivery(org, "del_bad_contested", "bat_bad");
        yield* seedDelivery(org, "del_bad_only", "bat_bad");
        yield* seedDelivery(org, "del_live_contested", null, "leased");

        const [liveShared] = yield* append(
          org,
          live(SOURCE, [note("s", { logicalId: shared })])
        );
        const backfill = yield* append(
          org,
          replay(SOURCE, [
            note("s", { logicalId: shared }),
            note("c", { logicalId: contested, title: "bad c" }),
            note("o", { logicalId: only, title: "bad o" }),
          ])
        );
        expect(tagsOf(backfill)).toEqual(["duplicate", "created", "created"]);
        const [, badContested, badOnly] = backfill.map(idOf);
        yield* back(org, liveShared ? idOf(liveShared) : "", "del_live_shared");
        yield* back(org, liveShared ? idOf(liveShared) : "", "del_bad_shared");
        yield* back(org, badContested ?? "", "del_bad_contested");
        yield* back(org, badOnly ?? "", "del_bad_only");

        const conflicted = yield* append(
          org,
          live(SOURCE, [
            note("c", {
              logicalId: contested,
              title: "live c",
              deliveryId: "del_live_contested",
            }),
          ])
        );
        expect(conflicted).toEqual([{ _tag: "rejected", reason: "conflict" }]);
        expect(yield* deliveryState(org, "del_live_contested")).toBe("held");

        yield* quarantine(org, "bat_bad");
        expect(yield* visibleNow(org)).toEqual([
          liveShared ? idOf(liveShared) : "",
        ]);
        expect(yield* deliveryState(org, "del_live_contested")).toBe("pending");

        const [promoted] = yield* append(
          org,
          live(SOURCE, [note("c", { logicalId: contested, title: "live c" })])
        );
        expect(promoted?._tag).toBe("created");

        const [fixed] = yield* append(
          org,
          replay(SOURCE, [
            note("o", { logicalId: only, title: "good o", expects: null }),
          ])
        );
        expect(fixed?._tag).toBe("created");
        expect(yield* visibleNow(org)).toEqual([
          liveShared ? idOf(liveShared) : "",
          promoted ? idOf(promoted) : "",
          fixed ? idOf(fixed) : "",
        ]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "a live delivery that conflicts with a version backed by another live delivery is not held",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_not_held";
        yield* seedSource(org, SOURCE);
        const logicalId = `${SOURCE}:livebacked`;
        yield* seedDelivery(org, "del_first", null);
        yield* seedDelivery(org, "del_second", null, "leased");
        const [first] = yield* append(
          org,
          live(SOURCE, [note("l", { logicalId })])
        );
        yield* back(org, first ? idOf(first) : "", "del_first");
        const second = yield* append(
          org,
          live(SOURCE, [
            note("l", { logicalId, title: "other", deliveryId: "del_second" }),
          ])
        );
        expect(second).toEqual([{ _tag: "rejected", reason: "conflict" }]);
        expect(yield* deliveryState(org, "del_second")).toBe("leased");
      })
  );

  test.effect(
    "retrying the same replay with a fresh batch id adds nothing",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_retry";
        yield* seedSource(org, SOURCE);
        const logicalId = `${SOURCE}:retried`;
        const [old] = yield* append(
          org,
          live(SOURCE, [note("r", { logicalId, title: "old" })])
        );
        const fixed = note("r", {
          logicalId,
          title: "fixed",
          expects: old ? idOf(old) : null,
        });
        const first = yield* append(org, replay(SOURCE, [fixed]));
        const logged = yield* rows<{ n: number }>(
          sql`select count(*)::int as n from ledger.version_log where org_id = ${org}`
        );
        const retried = yield* append(org, replay(SOURCE, [fixed]));
        expect(tagsOf([...first, ...retried])).toEqual([
          "created",
          "duplicate",
        ]);
        expect(yield* eventCount(org)).toBe(2);
        expect(
          yield* rows<{ n: number }>(
            sql`select count(*)::int as n from ledger.version_log where org_id = ${org}`
          )
        ).toEqual(logged);
      })
  );

  test.effect(
    "a keyless event whose corrected mapping changes its type and payload keeps its logical id through the replay",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_keyless";
        yield* seedSource(org, SOURCE);
        const [old] = yield* append(
          org,
          live(SOURCE, [note("k", { title: "mapped wrong" })])
        );
        const stored = yield* rows<{ logical_id: string }>(
          sql`select logical_id from ledger.events where org_id = ${org}`
        );
        const logicalId = stored[0]?.logical_id ?? "";
        const [fixed] = yield* append(
          org,
          replay(SOURCE, [
            note("k", {
              logicalId,
              type: "note.corrected",
              title: "mapped right",
              text: "new payload",
              expects: old ? idOf(old) : null,
            }),
          ])
        );
        expect(fixed?._tag).toBe("created");
        expect(
          yield* rows<{ logical_id: string }>(
            sql`select logical_id from ledger.current_versions where org_id = ${org} and until_seq is null`
          )
        ).toEqual([{ logical_id: logicalId }]);
      })
  );

  test.effect(
    "an old id no replayed output pairs with stays quarantined and non-current, and an unpairable output gets a new id",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_unpaired";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_multi");
        yield* seedDelivery(org, "del_multi", "bat_multi");
        const [slotA, slotB] = [`${SOURCE}:slot:a`, `${SOURCE}:slot:b`];
        const written = yield* append(
          org,
          replay(SOURCE, [
            note("a", { logicalId: slotA }),
            note("b", { logicalId: slotB }),
          ])
        );
        yield* Effect.forEach(written, (item) =>
          back(org, idOf(item), "del_multi")
        );
        yield* quarantine(org, "bat_multi");
        expect(yield* visibleNow(org)).toEqual([]);

        const replayed = yield* append(
          org,
          replay(SOURCE, [
            note("a", { logicalId: slotA, title: "a fixed", expects: null }),
            note("inserted", { logicalId: `${SOURCE}:slot:new` }),
          ])
        );
        expect(tagsOf(replayed)).toEqual(["created", "created"]);
        const current = yield* rows<{ logical_id: string }>(
          sql`select logical_id from ledger.current_versions where org_id = ${org} and until_seq is null and logical_id like '%:slot:%' order by logical_id`
        );
        expect(current.map(({ logical_id }) => logical_id)).toEqual([
          slotA,
          `${SOURCE}:slot:new`,
        ]);
      })
  );

  test.effect(
    "an unchanged output replayed after quarantine reopens its own version without inserting a second",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_unchanged";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_same");
        yield* seedDelivery(org, "del_same", "bat_same");
        const logicalId = `${SOURCE}:same`;
        const [original] = yield* append(
          org,
          replay(SOURCE, [note("same", { logicalId })])
        );
        const originalId = original ? idOf(original) : "";
        yield* back(org, originalId, "del_same");
        yield* quarantine(org, "bat_same");
        expect(yield* visibleNow(org)).toEqual([]);

        const replayed = yield* append(
          org,
          replay(SOURCE, [note("same", { logicalId, expects: null })])
        );
        expect(tagsOf(replayed)).toEqual(["duplicate"]);
        expect(replayed[0] ? idOf(replayed[0]) : "").toBe(originalId);
        expect(yield* eventCount(org)).toBe(1);
        expect(yield* visibleNow(org)).toEqual([originalId]);
        expect(yield* openVersions(org)).toEqual([]);

        const again = yield* append(
          org,
          replay(SOURCE, [note("same", { logicalId, expects: null })])
        );
        expect(tagsOf(again)).toEqual(["duplicate"]);
        expect(yield* visibleNow(org)).toEqual([originalId]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "a leased delivery whose lease token is gone refuses the append as lease_lost",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_null_lease";
        yield* seedSource(org, SOURCE);
        yield* execute(
          sql`insert into ledger.deliveries (org_id, id, source_id, key_scope, state, received_at) values (${org}, 'del_null', ${SOURCE}, 'scope', 'leased', now())`
        );
        const written = yield* append(
          org,
          live(SOURCE, [
            note("n", { logicalId: `${SOURCE}:null`, deliveryId: "del_null" }),
          ])
        );
        expect(written).toEqual([{ _tag: "rejected", reason: "lease_lost" }]);
        expect(yield* eventCount(org)).toBe(0);
      })
  );

  test.effect(
    "a bad batch output on X that deduped with an independent live X leaves X visible when quarantined and replayed to Y",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_wrong_key";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_wrong");
        yield* seedDelivery(org, "del_live_x", null);
        yield* seedDelivery(org, "del_wrong", "bat_wrong");
        const x = `${SOURCE}:x`;
        const y = `${SOURCE}:y`;
        const [liveX] = yield* append(
          org,
          live(SOURCE, [note("x", { logicalId: x })])
        );
        const [dedupedX] = yield* append(
          org,
          replay(SOURCE, [note("x", { logicalId: x })])
        );
        expect(dedupedX?._tag).toBe("duplicate");
        const liveXId = liveX ? idOf(liveX) : "";
        yield* back(org, liveXId, "del_live_x");
        yield* back(org, liveXId, "del_wrong");
        const [liveY] = yield* append(
          org,
          live(SOURCE, [note("y", { logicalId: y })])
        );

        yield* quarantine(org, "bat_wrong");
        const [convergedY] = yield* append(
          org,
          replay(SOURCE, [note("y", { logicalId: y })])
        );
        expect(convergedY?._tag).toBe("duplicate");
        expect(yield* visibleNow(org)).toEqual([
          liveXId,
          liveY ? idOf(liveY) : "",
        ]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "two competing superseders leave exactly one current version",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_race";
        yield* seedSource(org, SOURCE);
        const logicalId = `${SOURCE}:raced`;
        const [base] = yield* append(
          org,
          live(SOURCE, [note("race", { logicalId, title: "base" })])
        );
        const expects = base ? idOf(base) : null;
        const outcomes = yield* Effect.all(
          ["left", "right"].map((title) =>
            append(
              org,
              replay(SOURCE, [note("race", { logicalId, title, expects })])
            )
          ),
          { concurrency: "unbounded" }
        );
        expect(
          outcomes
            .flat()
            .map(({ _tag }) => _tag)
            .toSorted()
        ).toEqual(["created", "rejected"]);
        expect(yield* visibleNow(org)).toHaveLength(1);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "a quarantined id with no replay yet has no current version and leaves reads; a read pinned before the quarantine is unchanged, and the tail sees the quarantine at its seq",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_quarantine";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_q");
        yield* seedDelivery(org, "del_q", "bat_q");
        const [bad] = yield* append(
          org,
          replay(SOURCE, [note("q", { logicalId: `${SOURCE}:q` })])
        );
        yield* back(org, bad ? idOf(bad) : "", "del_q");
        const pinned = yield* watermark(org);

        yield* quarantine(org, "bat_q");

        expect(yield* visibleNow(org)).toEqual([]);
        expect(yield* visibleIds(org, pinned)).toEqual([bad ? idOf(bad) : ""]);
        const after = yield* watermark(org);
        const logged = yield* rows<{ seq: number; change: string }>(
          sql`select seq::int as seq, change from ledger.version_log where org_id = ${org} and change = 'quarantine'`
        );
        expect(logged).toHaveLength(1);
        expect(logged[0]?.seq).toBeLessThanOrEqual(after);
        const tail = yield* withDb((db) =>
          Effect.orDie(
            tailPage(db, wholeOrg(org), pinned, after, TAIL_PAGE, {})
          )
        );
        expect(tail.map(({ type }) => type)).toEqual([
          "avazal.batch.quarantined",
        ]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "reactivating a batch after a held live delivery was promoted keeps the live version",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_reactivate";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_r");
        yield* seedDelivery(org, "del_r_bad", "bat_r");
        yield* seedDelivery(org, "del_r_live", null, "leased");
        const held = `${SOURCE}:held`;
        const restored = `${SOURCE}:restored`;
        const bad = yield* append(
          org,
          replay(SOURCE, [
            note("held", { logicalId: held, title: "bad" }),
            note("restored", { logicalId: restored }),
          ])
        );
        yield* Effect.forEach(bad, (item) =>
          back(org, idOf(item), "del_r_bad")
        );
        yield* append(
          org,
          live(SOURCE, [
            note("held", {
              logicalId: held,
              title: "live",
              deliveryId: "del_r_live",
            }),
          ])
        );
        expect(yield* deliveryState(org, "del_r_live")).toBe("held");

        yield* quarantine(org, "bat_r");
        expect(yield* visibleNow(org)).toEqual([]);
        const [promoted] = yield* append(
          org,
          live(SOURCE, [note("held", { logicalId: held, title: "live" })])
        );

        yield* reactivate(org, "bat_r");
        expect(yield* visibleNow(org)).toEqual([
          bad[1] ? idOf(bad[1]) : "",
          promoted ? idOf(promoted) : "",
        ]);
        expect(yield* openVersions(org)).toEqual([]);
      })
  );

  test.effect(
    "a stale replay cannot replace a newer version, and a replay without an expected version is refused",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_stale";
        yield* seedSource(org, SOURCE);
        const logicalId = `${SOURCE}:stale`;
        const [base] = yield* append(
          org,
          live(SOURCE, [note("s", { logicalId, title: "base" })])
        );
        const expects = base ? idOf(base) : null;
        const [newer] = yield* append(
          org,
          replay(SOURCE, [note("s", { logicalId, title: "newer", expects })])
        );
        const stale = yield* append(
          org,
          replay(SOURCE, [note("s", { logicalId, title: "stale", expects })])
        );
        expect(stale).toEqual([{ _tag: "rejected", reason: "conflict" }]);
        expect(yield* visibleNow(org)).toEqual([newer ? idOf(newer) : ""]);

        const unguarded = note("s", { logicalId, title: "unguarded" });
        const refused = yield* Effect.exit(
          append(org, {
            sourceId: SOURCE,
            mode: "replay",
            items: [unguarded] as never,
          })
        );
        expect(Exit.isFailure(refused)).toBe(true);
        expect(yield* visibleNow(org)).toEqual([newer ? idOf(newer) : ""]);
      })
  );

  test.effect(
    "a source event typed as a batch control is refused, and reactivating a batch that is not quarantined fails",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_control";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_forged");
        yield* seedDelivery(org, "del_forged", "bat_forged");
        const [kept] = yield* append(
          org,
          replay(SOURCE, [note("f", { logicalId: `${SOURCE}:forged` })])
        );
        yield* back(org, kept ? idOf(kept) : "", "del_forged");
        const forged = yield* append(
          org,
          live(SOURCE, [
            note("forge", {
              type: "avazal.batch.quarantined",
              subject: "batch:bat_forged",
            }),
          ])
        );
        expect(forged).toEqual([{ _tag: "rejected", reason: "reserved" }]);
        const refused = yield* Effect.exit(
          withDb((db) => reactivateBatch(db, org, "bat_forged"))
        );
        expect(Exit.isFailure(refused)).toBe(true);
        yield* quarantine(org, "bat_forged");
        expect(yield* visibleNow(org)).toEqual([]);
        yield* reactivate(org, "bat_forged");
        expect(yield* visibleNow(org)).toEqual([kept ? idOf(kept) : ""]);
      })
  );

  test.effect(
    "a stale lease token cannot hold a delivery, and only the lease holder's conflict is held",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_stale_lease";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_l");
        yield* seedDelivery(org, "del_l_bad", "bat_l");
        yield* seedDelivery(org, "del_l_claimed", null, "leased");
        yield* seedDelivery(org, "del_l_done", null);
        const logicalId = `${SOURCE}:leased`;
        const [bad] = yield* append(
          org,
          replay(SOURCE, [note("l", { logicalId })])
        );
        yield* back(org, bad ? idOf(bad) : "", "del_l_bad");
        const stale = yield* append(
          org,
          live(SOURCE, [
            note("l", {
              logicalId,
              title: "stale",
              deliveryId: "del_l_claimed",
              leaseToken: "old-worker",
            }),
          ])
        );
        const finished = yield* append(
          org,
          live(SOURCE, [
            note("l", {
              logicalId,
              title: "finished",
              deliveryId: "del_l_done",
            }),
          ])
        );
        expect(tagsOf([...stale, ...finished])).toEqual([
          "rejected",
          "rejected",
        ]);
        expect(yield* deliveryState(org, "del_l_claimed")).toBe("leased");
        expect(yield* deliveryState(org, "del_l_done")).toBe("done");
        yield* append(
          org,
          live(SOURCE, [
            note("l", {
              logicalId,
              title: "current",
              deliveryId: "del_l_claimed",
            }),
          ])
        );
        expect(yield* deliveryState(org, "del_l_claimed")).toBe("held");
      })
  );

  test.effect(
    "disabling a source stops its intake at once without changing its chosen channels, and the reverse",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_switch";
        yield* seedSource(org, SOURCE);
        yield* execute(
          sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at) values (${org}, ${SOURCE}, 'C1', 'recording', 'per_a', now())`
        );
        const chosen = () =>
          rows<{ target: string; state: string; generation: number }>(
            sql`select target, state, generation from ledger.source_targets where org_id = ${org}`
          );
        const before = yield* chosen();

        yield* setSourceEnabled(org, SOURCE, false);
        const refused = yield* append(org, live(SOURCE, [note("off")]));
        expect(refused).toEqual([
          { _tag: "rejected", reason: "source_disabled" },
        ]);
        expect(yield* chosen()).toEqual(before);

        yield* setSourceEnabled(org, SOURCE, true);
        const accepted = yield* append(org, live(SOURCE, [note("off")]));
        expect(tagsOf(accepted)).toEqual(["created"]);
        expect(yield* chosen()).toEqual(before);
      })
  );

  test.effect(
    "an append under a stale lease writes and backs nothing, and one for a quarantined batch is refused",
    () =>
      Effect.gen(function* () {
        const org = "org_versions_fenced";
        yield* seedSource(org, SOURCE);
        yield* seedBatch(org, "bat_f");
        yield* seedDelivery(org, "del_f_stale", null, "leased");
        yield* seedDelivery(org, "del_f_batch", "bat_f", "leased");
        const backed = () =>
          Effect.map(
            rows<{ n: number }>(
              sql`select count(*)::int as n from ledger.version_backing where org_id = ${org}`
            ),
            ([row]) => row?.n
          );

        const stale = yield* append(
          org,
          live(SOURCE, [
            note("f", { deliveryId: "del_f_stale", leaseToken: "old-worker" }),
          ])
        );
        expect(stale).toEqual([{ _tag: "rejected", reason: "lease_lost" }]);

        yield* quarantine(org, "bat_f");
        const quarantined = yield* append(
          org,
          replay(SOURCE, [note("g", { deliveryId: "del_f_batch" })])
        );
        expect(quarantined).toEqual([
          { _tag: "rejected", reason: "quarantined" },
        ]);
        expect(yield* eventCount(org)).toBe(0);
        expect(yield* backed()).toBe(0);

        const owned = yield* append(
          org,
          live(SOURCE, [note("f", { deliveryId: "del_f_stale" })])
        );
        expect(tagsOf(owned)).toEqual(["created"]);
        expect(yield* backed()).toBe(1);
      })
  );
});
