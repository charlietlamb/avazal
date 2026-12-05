import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Either, Option, Schema, TestClock, TestContext } from "effect";
import { Door } from "../../src/intake/door";
import { EventsWrite } from "../../src/intake/events-write";
import { IntakeLimits } from "../../src/intake/intake-limits";
import { IntakeRate } from "../../src/intake/intake-rate";
import { MapJob } from "../../src/intake/map-job";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { EventsWriteRequest } from "../../src/schema/events-write";
import { OrganizationId } from "../../src/schema/ids";
import {
  genericSource,
  intakeLayer,
  nowMillis,
  signed,
} from "../support/test-intake";
import { execute, rows, setSourceEnabled } from "../support/test-store";

const receive = (source: string, body: unknown, id: string) =>
  Effect.flatMap(nowMillis, (now) =>
    Effect.flatMap(Door, (door) => door.receive(source, signed(body, id, now)))
  );

const decodeRequest = Schema.decodeUnknownSync(EventsWriteRequest);
const EVENT_ID = /^evt_/;
const RUN = Date.now().toString(36);

const drain = Effect.flatMap(MapJob, (job) => job.runOnce);

const deliveries = (org: string) =>
  rows<{ state: string; reason: string | null; event_ids: string[] | null }>(
    sql`select state, reason, event_ids from ledger.deliveries where org_id = ${org} order by received_at`
  );

const events = (org: string) =>
  rows<{ logical_id: string; type: string }>(
    sql`select logical_id, type from ledger.events where org_id = ${org} order by seq`
  );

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

it.live(intakeLayer)("intake", (test) => {
  test.effect(
    "a signed delivery is stored, answered and mapped by the job",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_door_${RUN}`;
        const source = yield* genericSource(org);
        const accepted = yield* receive(source, { hello: 1 }, "msg_1");
        expect(accepted._tag).toBe("accepted");
        const again = yield* receive(source, { hello: 1 }, "msg_1");
        expect(again).toEqual(
          "deliveryId" in accepted
            ? { _tag: "duplicate", deliveryId: accepted.deliveryId }
            : accepted
        );
        yield* drain;
        const stored = yield* events(org);
        expect(stored.map((event) => event.type)).toEqual(["generic.received"]);
        expect(yield* deliveries(org)).toEqual([
          {
            state: "done",
            reason: null,
            event_ids: [expect.stringMatching(EVENT_ID)],
          },
        ]);
      })
  );

  test.effect("tampered, oversized and unknown deliveries store nothing", () =>
    Effect.gen(function* () {
      const org = `org_intake_reject_${RUN}`;
      const source = yield* genericSource(org);
      const door = yield* Door;
      const now = yield* nowMillis;
      const delivery = signed({ a: 1 }, "msg_t", now);
      const tampered = {
        ...delivery,
        body: new TextEncoder().encode('{"a":2}'),
      };
      const huge = signed({ a: "x".repeat(1_048_577) }, "msg_h", now);
      const results = yield* Effect.all(
        [
          door.receive(source, tampered),
          door.receive(source, huge),
          door.receive("src_missing", delivery),
        ].map((call) => Effect.either(Effect.map(call, () => "stored"))),
        { concurrency: "unbounded" }
      );
      expect(
        results.map((result) =>
          Either.isLeft(result) ? result.left._tag : result.right
        )
      ).toEqual(["SignatureRejected", "DeliveryTooLarge", "SourceNotFound"]);
      expect(yield* deliveries(org)).toEqual([]);
    })
  );

  test.effect(
    "a disabled or erased source drops deliveries before storing them",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_fence_${RUN}`;
        const source = yield* genericSource(org);
        yield* setSourceEnabled(org, source, false);
        const off = yield* receive(source, { a: 1 }, "msg_off");
        yield* setSourceEnabled(org, source, true);
        const on = yield* receive(source, { a: 1 }, "msg_on");
        yield* execute(
          sql`insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at) values (${org}, 'source', ${source}, 1, ${source}, now())`
        );
        const erased = yield* receive(source, { a: 2 }, "msg_erased");
        expect([off, on._tag, erased]).toEqual([
          { _tag: "dropped", reason: "source_disabled" },
          "accepted",
          { _tag: "dropped", reason: "erased" },
        ]);
        expect((yield* deliveries(org)).length).toBe(1);
      })
  );

  test.effect("a redelivery after the 7-day window is stored again", () =>
    Effect.gen(function* () {
      const org = `org_intake_window_${RUN}`;
      const source = yield* genericSource(org);
      const first = yield* receive(source, { a: 1 }, "msg_w");
      yield* execute(
        sql`update ledger.dedupe set seen_at = now() - interval '7 days 1 second' where org_id = ${org}`
      );
      const later = yield* receive(source, { a: 1 }, "msg_w");
      expect(first._tag).toBe("accepted");
      expect(later._tag).toBe("accepted");
      expect(later).not.toEqual(first);
    })
  );

  test.effect(
    "a mapping expands a delivery by event key, and a changed payload under a key conflicts",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_map_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        const items = [
          { id: "d1", sha: "aaa" },
          { id: "d2", sha: "bbb" },
        ];
        yield* receive(source, { service: "api", items }, "msg_m1");
        yield* drain;
        yield* receive(
          source,
          { service: "api", items: [{ id: "d1", sha: "ccc" }] },
          "msg_m2"
        );
        yield* drain;
        expect(yield* events(org)).toEqual([
          { logical_id: `${source}:deploy:d1`, type: "deploy.finished" },
          { logical_id: `${source}:deploy:d2`, type: "deploy.finished" },
        ]);
        expect(
          (yield* deliveries(org)).map(({ state, reason }) => [state, reason])
        ).toEqual([
          ["done", null],
          ["done", "conflict"],
        ]);
      })
  );

  test.effect(
    "a delivery whose worker died is re-leased once its lease lapses and appended once",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_crash_${RUN}`;
        const source = yield* genericSource(org);
        yield* receive(source, { a: 1 }, "msg_c");
        const store = yield* IntakeStore;
        const died = yield* store.claim(100);
        expect(died.some((claimed) => claimed.row.org_id === org)).toBe(true);
        expect(
          (yield* store.claim(100)).some(
            (claimed) => claimed.row.org_id === org
          )
        ).toBe(false);
        yield* execute(
          sql`update ledger.deliveries set lease_until = now() - interval '1 second' where org_id = ${org}`
        );
        yield* drain;
        const stale = died.find((claimed) => claimed.row.org_id === org);
        if (stale !== undefined) {
          yield* store.finish(stale, {
            state: "failed",
            reason: "mapping",
            eventIds: [],
          });
        }
        expect((yield* events(org)).length).toBe(1);
        expect(
          (yield* deliveries(org)).map(({ state, reason }) => [state, reason])
        ).toEqual([["done", null]]);
      })
  );

  test.effect(
    "a final attempt whose worker died fails the delivery instead of leasing it forever",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_exhausted_${RUN}`;
        const source = yield* genericSource(org);
        yield* receive(source, { a: 1 }, "msg_x");
        const { maxAttempts } = yield* IntakeLimits;
        yield* execute(
          sql`update ledger.deliveries set state = 'leased', attempts = ${maxAttempts}, lease_until = now() - interval '1 second' where org_id = ${org}`
        );
        yield* drain;
        expect(
          (yield* deliveries(org)).map(({ state, reason }) => [state, reason])
        ).toEqual([["failed", "attempts"]]);
        expect(yield* events(org)).toEqual([]);
      })
  );

  test.effect("each mapped event spends the org's event rate", () =>
    Effect.gen(function* () {
      const org = `org_intake_rate_${RUN}`;
      const source = yield* genericSource(org, { mapping });
      const items = Array.from({ length: 100 }, (_, index) => ({
        id: `d${index}`,
        sha: `s${index}`,
      }));
      yield* receive(source, { service: "api", items }, "msg_r");
      yield* drain;
      expect((yield* events(org)).length).toBe(100);
      const rate = yield* IntakeRate;
      const left = yield* Effect.either(rate.take(org, 460));
      expect(Either.isLeft(left) && left.left._tag).toBe("RateLimited");
    })
  );

  test.effect("forged deliveries spend none of the org's event rate", () =>
    Effect.gen(function* () {
      const org = `org_intake_forged_${RUN}`;
      const source = yield* genericSource(org);
      const door = yield* Door;
      const now = yield* nowMillis;
      const delivery = signed({ a: 1 }, "msg_f", now);
      const forged = {
        ...delivery,
        body: new TextEncoder().encode('{"a":2}'),
      };
      yield* Effect.forEach(
        Array.from({ length: 20 }, () => forged),
        (attempt) => Effect.either(door.receive(source, attempt)),
        { discard: true }
      );
      const rate = yield* IntakeRate;
      expect(Either.isRight(yield* Effect.either(rate.take(org, 500)))).toBe(
        true
      );
    })
  );

  test.effect(
    "a rate-limited mapping releases its lease until the bucket refills, without spending an attempt",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_wait_${RUN}`;
        const source = yield* genericSource(org, { mapping });
        const items = Array.from({ length: 100 }, (_, index) => ({
          id: `d${index}`,
          sha: `s${index}`,
        }));
        yield* receive(source, { service: "api", items }, "msg_q");
        const rate = yield* IntakeRate;
        yield* rate.take(org, 499);
        yield* drain;
        expect(yield* events(org)).toEqual([]);
        expect(
          yield* rows<{
            state: string;
            attempts: number;
            lease_token: string | null;
            deferred: boolean;
          }>(
            sql`select state, attempts, lease_token, lease_until > now() as deferred from ledger.deliveries where org_id = ${org}`
          )
        ).toEqual([
          { state: "leased", attempts: 0, lease_token: null, deferred: true },
        ]);
        expect(
          (yield* (yield* IntakeStore).claim(100)).some(
            (claimed) => claimed.row.org_id === org
          )
        ).toBe(false);
      })
  );

  test.effect(
    "changing a mapping re-normalises stored deliveries as replayed versions of the same logical ids",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_remap_${RUN}`;
        const keyless = { ...mapping, eventKey: undefined };
        const source = yield* genericSource(org, {
          mapping: { ...keyless, type: "deploy.started" },
        });
        yield* receive(
          source,
          { service: "api", items: [{ id: "d1", sha: "aaa" }] },
          "msg_r1"
        );
        yield* drain;
        const store = yield* IntakeStore;
        const batch = yield* store.remap(org, source, {
          ...keyless,
          version: "v2",
        });
        expect(Option.isSome(batch)).toBe(true);
        yield* drain;
        const all = yield* events(org);
        expect(all.map((event) => event.type)).toEqual([
          "deploy.started",
          "deploy.finished",
        ]);
        expect(new Set(all.map((event) => event.logical_id)).size).toBe(1);
        expect(
          yield* rows<{ type: string }>(
            sql`select e.type from ledger.current_versions c join ledger.events e on e.org_id = c.org_id and e.id = c.event_id where c.org_id = ${org} and c.until_seq is null`
          )
        ).toEqual([{ type: "deploy.finished" }]);
        expect(
          (yield* deliveries(org)).map(({ state, reason }) => [state, reason])
        ).toEqual([
          ["done", null],
          ["done", null],
        ]);
      })
  );

  test.effect(
    "only the newest correction writes when two remaps are queued before mapping",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_remap_twice_${RUN}`;
        const keyless = { ...mapping, eventKey: undefined };
        const source = yield* genericSource(org, {
          mapping: { ...keyless, type: "deploy.started" },
        });
        yield* receive(
          source,
          { service: "api", items: [{ id: "d1", sha: "aaa" }] },
          "msg_t1"
        );
        yield* drain;
        const store = yield* IntakeStore;
        yield* store.remap(org, source, { ...keyless, version: "v2" });
        yield* store.remap(org, source, {
          ...keyless,
          version: "v3",
          type: "deploy.rolled_back",
        });
        yield* drain;
        const all = yield* events(org);
        expect(all.map((event) => event.type).sort()).toEqual([
          "deploy.rolled_back",
          "deploy.started",
        ]);
        expect(new Set(all.map((event) => event.logical_id)).size).toBe(1);
        expect(
          yield* rows<{ type: string }>(
            sql`select e.type from ledger.current_versions c join ledger.events e on e.org_id = c.org_id and e.id = c.event_id where c.org_id = ${org} and c.until_seq is null`
          )
        ).toEqual([{ type: "deploy.rolled_back" }]);
      })
  );

  test.effect(
    "events.write appends synchronously with one result per event",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_write_${RUN}`;
        const source = yield* genericSource(org, { secrets: [] });
        const write = yield* EventsWrite;
        const event = { type: "note.added", subject: "note:1", title: "one" };
        const { items } = yield* write.write(
          OrganizationId.make(org),
          source,
          decodeRequest({
            events: [event, event, { ...event, subject: "note:2" }],
          })
        );
        expect(items.map((item) => item._tag)).toEqual([
          "created",
          "duplicate",
          "created",
        ]);
      })
  );

  test.effect(
    "source creation is capped atomically per key per day and per org",
    () =>
      Effect.gen(function* () {
        const org = `org_intake_quota_${RUN}`;
        const created = yield* Effect.all(
          Array.from({ length: 12 }, (_, index) =>
            Effect.either(genericSource(org, { name: `s${index}` }))
          ),
          { concurrency: "unbounded" }
        );
        expect(created.filter(Either.isRight).length).toBe(10);
        expect(
          created.filter(Either.isLeft).map((failed) => failed.left._tag)
        ).toEqual(["SourceQuotaReached", "SourceQuotaReached"]);
        yield* TestClock.adjust("1 day");
        expect(Either.isRight(yield* Effect.either(genericSource(org)))).toBe(
          true
        );
        const others = yield* Effect.all(
          Array.from({ length: 45 }, (_, index) =>
            Effect.either(genericSource(org, { createdBy: `key_${index % 9}` }))
          ),
          { concurrency: 8 }
        );
        const total = yield* rows<{ count: string }>(
          sql`select count(*)::text as count from ledger.sources where org_id = ${org}`
        );
        expect(others.filter(Either.isLeft).length).toBe(6);
        expect(total).toEqual([{ count: "50" }]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );
});
