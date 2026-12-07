import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, TestClock, TestContext } from "effect";
import { Door } from "../../src/intake/door";
import { MapJob } from "../../src/intake/map-job";
import { personOf } from "../../src/schema/person-of";
import { SourceAdapters } from "../../src/sources/source-adapters";
import { intakeLayer, nowMillis, signed } from "../support/test-intake";
import {
  MEMBER_IMAGE,
  MEMBER_USER_ID,
  sourcesApi,
  TEST_ORIGIN,
} from "../support/test-sources-api";
import { execute, rows, seedSource } from "../support/test-store";

const RUN = Date.now().toString(36);
const SECRET_SHAPE = /^whsec_/;
const SOURCE_ID = /^src_/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

const mapping = {
  version: "v1",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
};

const receive = (source: string, secret: string, id: string, body: object) =>
  Effect.flatMap(nowMillis, (now) =>
    Effect.flatMap(Door, (door) =>
      Effect.either(door.receive(source, signed(body, id, now, secret)))
    )
  );

const secretOf = (body: Record<string, unknown>) => String(body.secret);

it.live(intakeLayer)("sources and deliveries API", (test) => {
  test.effect("create returns the secret once and list and get hide it", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_create_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Deploys",
        kind: "webhook",
        mapping,
      });
      const secret = secretOf(created.body);
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        name: "Deploys",
        kind: "webhook",
        enabled: true,
        mapping,
        secret: expect.stringMatching(SECRET_SHAPE),
      });
      const id = String(created.body.id);
      expect(id).toMatch(SOURCE_ID);
      const listed = yield* api("sources.list", org);
      const fetched = yield* api("sources.get", org, { id });
      const expected = {
        id,
        kind: "webhook",
        name: "Deploys",
        status: "waiting",
        owner: { id: "per_key_test", name: "key_test" },
        visibility: "workspace",
        createdAt: expect.stringMatching(ISO_INSTANT),
        webhook: {
          url: `${TEST_ORIGIN}/webhooks/in/${id}`,
          secretHint: secret.slice(-4),
          fields: [
            { label: "Type", path: "deploy.finished" },
            { label: "Subject", path: "service:{$root.service}" },
            { label: "Title", path: "Deployed {$.sha}" },
          ],
        },
        enabled: true,
        mapping,
      };
      expect(listed.body).toEqual({ items: [expected] });
      expect(fetched.body).toEqual(expected);
      const elsewhere = yield* api(
        "sources.get",
        { org: `${org.org}_b` },
        {
          id,
        }
      );
      expect(elsewhere.status).toBe(404);
      expect(elsewhere.body).toMatchObject({ _tag: "SourceNotFound" });
      const unknown = yield* api("sources.get", org, { id: "src_nope" });
      expect(unknown.status).toBe(404);
    })
  );

  test.effect("the ledger's own source never reaches list or get", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_internal_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Deploys",
        kind: "webhook",
      });
      yield* seedSource(org.org, "src_ledger", "ledger");
      const listed = yield* api("sources.list", org);
      const fetched = yield* api("sources.get", org, { id: "src_ledger" });
      const deliveries = yield* api("deliveries.list", org, {
        sourceId: "src_ledger",
      });
      expect(listed.status).toBe(200);
      expect(
        (listed.body.items as { id: string }[]).map(({ id }) => id)
      ).toEqual([String(created.body.id)]);
      expect(fetched.status).toBe(404);
      expect(deliveries.status).toBe(404);
    })
  );

  test.effect("a Slack source is only made by installing the app", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_slack_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Slack",
        kind: "slack",
        secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
      });
      const listed = yield* api("sources.list", org);
      expect(created.status).toBe(400);
      expect(listed.body.items).toEqual([]);
    })
  );

  test.effect("deliveries sharing a received time page without gaps", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_ties_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Feed",
        kind: "webhook",
      });
      const sourceId = String(created.body.id);
      yield* execute(
        sql`insert into ledger.deliveries (org_id, id, source_id, key_scope, received_at)
          select ${org.org}, 'dlv_' || n, ${sourceId}, 'scope', timestamptz '2026-01-01 00:00:00+00'
          from generate_series(1, 5) as n`
      );
      const seen: string[] = [];
      let cursor: unknown;
      do {
        const page = yield* api("deliveries.list", org, {
          sourceId,
          limit: 2,
          ...(cursor ? { cursor } : {}),
        });
        seen.push(...(page.body.items as { id: string }[]).map(({ id }) => id));
        cursor = page.body.nextCursor;
      } while (cursor);
      expect(seen).toEqual(["dlv_5", "dlv_4", "dlv_3", "dlv_2", "dlv_1"]);
    })
  );

  test.effect(
    "a supplied secret is used and a generated one signs at the door",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const org = { org: `org_api_secret_${RUN}` };
        const own = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
        const supplied = yield* api("sources.create", org, {
          name: "Own",
          kind: "webhook",
          secret: own,
        });
        expect(secretOf(supplied.body)).toBe(own);
        const generated = yield* api("sources.create", org, {
          name: "Generated",
          kind: "webhook",
        });
        const accepted = yield* receive(
          String(generated.body.id),
          secretOf(generated.body),
          "msg_gen",
          { a: 1 }
        );
        expect(accepted).toMatchObject({ right: { _tag: "accepted" } });
        const wrong = yield* receive(
          String(generated.body.id),
          own,
          "msg_wrong",
          { a: 1 }
        );
        expect(wrong).toMatchObject({ left: { _tag: "SignatureRejected" } });
        const rejected = yield* Effect.forEach(
          [
            "short",
            "whsec_c2VjcmV0LWJ1dC13cm9uZw==",
            "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaS",
            "whsec_MfKQ9r8G!YqrTwjUPD8ILPZIo2LaLaSw",
            "MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLa-_",
          ],
          (secret) =>
            api("sources.create", org, {
              name: "Weak",
              kind: "webhook",
              secret,
            })
        );
        expect(rejected.map((result) => result.status)).toEqual([
          400, 400, 400, 400, 400,
        ]);
        const bare = yield* api("sources.create", org, {
          name: "Bare",
          kind: "webhook",
          secret: "MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
        });
        expect(bare.status).toBe(201);
      })
  );

  test.effect(
    "the catalog lists every kind, how it connects and its targets",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const catalog = yield* api("sources.catalog", {
          org: `org_api_catalog_${RUN}`,
          scopes: ["ledger:read"],
        });
        expect(catalog.body).toEqual({
          items: [
            {
              id: "cat_webhook",
              kind: "webhook",
              name: "Webhook",
              connects: ["webhook"],
            },
            {
              id: "cat_github",
              kind: "github",
              name: "GitHub",
              connects: ["oauth", "webhook"],
              target: "repo",
            },
            {
              id: "cat_slack",
              kind: "slack",
              name: "Slack",
              connects: [],
              target: "channel",
            },
            {
              id: "cat_linear",
              kind: "linear",
              name: "Linear",
              connects: ["oauth"],
              target: "team",
            },
            {
              id: "cat_gmail",
              kind: "gmail",
              name: "Gmail",
              connects: ["oauth"],
              target: "label",
            },
          ],
        });
      })
  );

  test.effect(
    "update renames, remaps and switches intake off and on at once",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const org = { org: `org_api_update_${RUN}` };
        const created = yield* api("sources.create", org, {
          name: "Before",
          kind: "webhook",
        });
        const id = String(created.body.id);
        const secret = secretOf(created.body);
        const renamed = yield* api("sources.update", org, {
          id,
          name: "After",
          mapping,
        });
        expect(renamed.body).toMatchObject({
          name: "After",
          mapping,
          enabled: true,
        });
        const off = yield* api("sources.update", org, { id, enabled: false });
        expect(off.body).toMatchObject({
          name: "After",
          mapping,
          enabled: false,
        });
        expect(yield* receive(id, secret, "msg_off", { a: 1 })).toMatchObject({
          right: { _tag: "dropped", reason: "source_disabled" },
        });
        yield* api("sources.update", org, { id, enabled: true });
        expect(yield* receive(id, secret, "msg_on", { a: 1 })).toMatchObject({
          right: { _tag: "accepted" },
        });
        const missing = yield* api("sources.update", org, {
          id: "src_nope",
          name: "x",
        });
        expect(missing.status).toBe(404);
      })
  );

  test.effect("an update applies name, mapping and replay together once", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_atomic_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Atomic",
        kind: "webhook",
      });
      const id = String(created.body.id);
      yield* receive(id, secretOf(created.body), "msg_atomic", { a: 1 });
      const counts = rows<{ batches: string; replays: string }>(
        sql`select (select count(*) from ledger.batches where org_id = ${org.org}) as batches,
          (select count(*) from ledger.deliveries where org_id = ${org.org} and replay_of is not null) as replays`
      );
      const changed = yield* api("sources.update", org, {
        id,
        name: "Renamed",
        mapping,
      });
      expect(changed.body).toMatchObject({ name: "Renamed", mapping });
      const afterChange = yield* counts;
      expect(afterChange[0]?.replays).toBe("1");
      const unchanged = yield* api("sources.update", org, {
        id,
        name: "Renamed again",
        mapping: { ...mapping },
      });
      expect(unchanged.body).toMatchObject({
        name: "Renamed again",
        mapping,
      });
      expect(yield* counts).toEqual(afterChange);
      const missing = yield* api("sources.update", org, {
        id: "src_nope",
        name: "x",
        mapping,
      });
      expect(missing.status).toBe(404);
    })
  );

  test.effect("a source whose kind has no mapping refuses one", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_unmappable_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Plain",
        kind: "webhook",
      });
      const id = String(created.body.id);
      const refused = yield* api("sources.update", org, {
        id,
        name: "Changed",
        mapping,
      });
      const refusedCreate = yield* api("sources.create", org, {
        name: "Mapped",
        kind: "webhook",
        mapping,
      });
      expect([refused.status, refusedCreate.status]).toEqual([400, 400]);
      expect(refused.body).toMatchObject({ _tag: "MappingUnsupported" });
      const fetched = yield* api("sources.get", org, { id });
      expect(fetched.body).toMatchObject({ name: "Plain" });
    }).pipe(
      Effect.provideServiceEffect(
        SourceAdapters,
        Effect.map(SourceAdapters, (adapters) => ({
          ...adapters,
          generic: { ...adapters.generic, mappable: false },
        }))
      )
    )
  );

  test.effect("webhook fields list the optional mapping rows too", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_fields_${RUN}` };
      const full = {
        ...mapping,
        actor: "{$.who}",
        text: "$.note",
        url: "$.link",
        occurredAt: "$.at",
      };
      const created = yield* api("sources.create", org, {
        name: "Full",
        kind: "webhook",
        mapping: full,
      });
      const bare = yield* api("sources.create", org, {
        name: "Bare",
        kind: "webhook",
      });
      expect(created.body.webhook).toMatchObject({
        fields: [
          { label: "Type", path: "deploy.finished" },
          { label: "Subject", path: "service:{$root.service}" },
          { label: "Title", path: "Deployed {$.sha}" },
          { label: "Actor", path: "{$.who}" },
          { label: "Text", path: "$.note" },
          { label: "URL", path: "$.link" },
          { label: "Occurred at", path: "$.at" },
        ],
      });
      expect(bare.body.webhook).toMatchObject({ fields: [] });
    })
  );

  test.effect("owners resolve to the member's name and image", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = { org: `org_api_owner_${RUN}`, principal: MEMBER_USER_ID };
      const created = yield* api("sources.create", org, {
        name: "Mine",
        kind: "webhook",
      });
      const stranger = yield* api(
        "sources.create",
        { org: org.org, principal: "key_unknown" },
        { name: "Theirs", kind: "webhook" }
      );
      const expectedOwner = {
        id: personOf(MEMBER_USER_ID),
        name: "Ada Lovelace",
        image: MEMBER_IMAGE,
      };
      const listed = yield* api("sources.list", org);
      expect(created.body.owner).toEqual(expectedOwner);
      expect(stranger.body.owner).toEqual({
        id: "per_key_unknown",
        name: "key_unknown",
      });
      expect(
        (listed.body.items as { owner: unknown }[]).map(({ owner }) => owner)
      ).toEqual([expectedOwner, stranger.body.owner]);
    })
  );

  test.effect("the last visible event shows once a source has one", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const drain = Effect.flatMap(MapJob, (job) => job.runOnce);
      const org = { org: `org_api_last_${RUN}` };
      const quiet = yield* api("sources.create", org, {
        name: "Quiet",
        kind: "webhook",
        mapping,
      });
      const busy = yield* api("sources.create", org, {
        name: "Busy",
        kind: "webhook",
        mapping,
      });
      const busyId = String(busy.body.id);
      expect(quiet.body.lastEvent).toBeUndefined();
      expect(busy.body.lastEvent).toBeUndefined();
      yield* receive(busyId, secretOf(busy.body), "msg_first", {
        service: "api",
        sha: "aaa",
      });
      yield* drain;
      yield* TestClock.adjust("1 minute");
      yield* receive(busyId, secretOf(busy.body), "msg_second", {
        service: "api",
        sha: "bbb",
      });
      yield* drain;
      const listed = yield* api("sources.list", org);
      const fetched = yield* api("sources.get", org, { id: busyId });
      const byName = Object.fromEntries(
        (
          listed.body.items as {
            name: string;
            lastEvent?: { at: string; title: string };
          }[]
        ).map((item) => [item.name, item.lastEvent])
      );
      expect(byName.Quiet).toBeUndefined();
      expect(byName.Busy).toEqual({
        at: expect.stringMatching(ISO_INSTANT),
        title: "Deployed bbb",
      });
      expect(fetched.body.lastEvent).toEqual(byName.Busy);
      yield* api("sources.update", org, { id: busyId, enabled: false });
      const off = yield* api("sources.get", org, { id: busyId });
      expect(off.body.lastEvent).toBeUndefined();
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("a mapping change re-normalises stored deliveries", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const drain = Effect.flatMap(MapJob, (job) => job.runOnce);
      const org = { org: `org_api_remap_${RUN}` };
      const created = yield* api("sources.create", org, {
        name: "Remap",
        kind: "webhook",
      });
      const id = String(created.body.id);
      yield* receive(id, secretOf(created.body), "msg_remap", {
        service: "api",
        sha: "aaa",
      });
      yield* drain;
      yield* api("sources.update", org, { id, mapping });
      yield* drain;
      expect(
        yield* rows<{ type: string }>(
          sql`select type from ledger.events where org_id = ${org.org} order by seq`
        )
      ).toEqual([{ type: "generic.received" }, { type: "deploy.finished" }]);
    })
  );

  test.effect(
    "rotating keeps the old secret for a day and the new one at once",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const org = { org: `org_api_rotate_${RUN}` };
        const created = yield* api("sources.create", org, {
          name: "Rotating",
          kind: "webhook",
        });
        const id = String(created.body.id);
        const oldSecret = secretOf(created.body);
        const rotated = yield* api("sources.rotateSecret", org, { id });
        expect(rotated.status).toBe(200);
        const newSecret = secretOf(rotated.body);
        expect(newSecret).not.toBe(oldSecret);
        expect(rotated.body).toMatchObject({ id, name: "Rotating" });
        const accepted = (secret: string, key: string) =>
          Effect.map(
            receive(id, secret, key, { a: 1 }),
            (result) => result._tag
          );
        expect(yield* accepted(newSecret, "msg_new")).toBe("Right");
        expect(yield* accepted(oldSecret, "msg_old")).toBe("Right");
        yield* TestClock.adjust("25 hours");
        expect(yield* accepted(oldSecret, "msg_old_late")).toBe("Left");
        expect(yield* accepted(newSecret, "msg_new_late")).toBe("Right");
        const missing = yield* api("sources.rotateSecret", org, {
          id: "src_nope",
        });
        expect(missing.status).toBe(404);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("creation is limited per key a day and per org, atomically", () =>
    Effect.gen(function* () {
      const api = yield* sourcesApi;
      const org = `org_api_quota_${RUN}`;
      const create = (principal: string, name: string) =>
        api("sources.create", { org, principal }, { name, kind: "webhook" });
      const perKey = yield* Effect.all(
        Array.from({ length: 12 }, (_, index) => create("key_a", `a${index}`)),
        { concurrency: 6 }
      );
      expect(perKey.filter((result) => result.status === 201)).toHaveLength(10);
      const refused = perKey.filter((result) => result.status === 429);
      expect(refused).toHaveLength(2);
      expect(refused[0]?.body).toMatchObject({ _tag: "SourceQuotaReached" });
      const others = yield* Effect.all(
        Array.from({ length: 45 }, (_, index) =>
          create(`key_${index % 9}`, `o${index}`)
        ),
        { concurrency: 8 }
      );
      expect(others.filter((result) => result.status === 429)).toHaveLength(5);
      const listed = yield* api("sources.list", { org });
      expect(listed.body.items).toHaveLength(50);
      yield* TestClock.adjust("1 day");
      expect((yield* create("key_a", "later")).status).toBe(429);
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "run credentials, read-only keys and anonymous callers are refused",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const org = `org_api_auth_${RUN}`;
        const body = { name: "Nope", kind: "webhook" };
        const run = yield* api(
          "sources.create",
          { org, credential: "run" },
          body
        );
        const read = yield* api(
          "sources.create",
          { org, scopes: ["ledger:read"] },
          body
        );
        const anonymous = yield* api("sources.create", undefined, body);
        expect([run.status, read.status, anonymous.status]).toEqual([
          403, 403, 401,
        ]);
        expect(run.body).toMatchObject({ _tag: "CredentialRefused" });
        const listed = yield* api("sources.list", { org });
        expect(listed.body).toEqual({ items: [] });
        const readList = yield* api("sources.list", {
          org,
          scopes: ["ledger:read"],
        });
        expect(readList.status).toBe(200);
        const readUpdate = yield* api(
          "sources.update",
          { org, scopes: ["ledger:read"] },
          { id: "src_nope", name: "x" }
        );
        expect(readUpdate.status).toBe(403);
        const refusedRemovals = yield* Effect.all([
          api(
            "sources.remove",
            { org, scopes: ["ledger:read"] },
            { id: "src_nope" }
          ),
          api("sources.remove", { org, credential: "run" }, { id: "src_nope" }),
          api("sources.remove", undefined, { id: "src_nope" }),
        ]);
        expect(refusedRemovals.map(({ status }) => status)).toEqual([
          403, 403, 401,
        ]);
        const runList = yield* api("sources.list", {
          org,
          credential: "run",
        });
        expect(runList.status).toBe(403);
      })
  );

  test.effect(
    "deliveries list newest first with state and event ids, never payloads",
    () =>
      Effect.gen(function* () {
        const api = yield* sourcesApi;
        const org = { org: `org_api_deliveries_${RUN}` };
        const created = yield* api("sources.create", org, {
          name: "Feed",
          kind: "webhook",
        });
        const id = String(created.body.id);
        const secret = secretOf(created.body);
        yield* Effect.forEach(["one", "two", "three"], (key) =>
          receive(id, secret, `msg_${key}`, { secretPayload: key }).pipe(
            Effect.zipLeft(TestClock.adjust("1 second"))
          )
        );
        const before = yield* api("deliveries.list", org, { sourceId: id });
        expect(
          (before.body.items as { state: string }[]).map((item) => item.state)
        ).toEqual(["pending", "pending", "pending"]);
        yield* Effect.flatMap(MapJob, (job) => job.runOnce);
        const first = yield* api("deliveries.list", org, {
          sourceId: id,
          limit: 2,
        });
        expect(first.status).toBe(200);
        const items = first.body.items as {
          id: string;
          state: string;
          eventIds: string[];
          receivedAt: string;
        }[];
        expect(items).toHaveLength(2);
        expect(items[0]?.receivedAt > (items[1]?.receivedAt ?? "")).toBe(true);
        expect(items[0]).toMatchObject({
          state: "done",
          reason: null,
          eventIds: [expect.any(String)],
        });
        expect(JSON.stringify(first.body)).not.toContain("secretPayload");
        const second = yield* api("deliveries.list", org, {
          sourceId: id,
          limit: 2,
          cursor: first.body.nextCursor,
        });
        const rest = second.body.items as { id: string; receivedAt: string }[];
        expect(rest).toHaveLength(1);
        expect(second.body.nextCursor).toBeNull();
        expect(rest[0]?.id).not.toBe(items[0]?.id);
        expect(rest[0]?.id).not.toBe(items[1]?.id);
        expect(rest[0]?.receivedAt < (items[1]?.receivedAt ?? "")).toBe(true);
        const forged = yield* api("deliveries.list", org, {
          sourceId: id,
          cursor: "not-a-cursor",
        });
        expect(forged.status).toBe(400);
        const unknown = yield* api("deliveries.list", org, {
          sourceId: "src_nope",
        });
        expect(unknown.status).toBe(404);
        const foreign = yield* api(
          "deliveries.list",
          { org: `${org.org}_b` },
          {
            sourceId: id,
          }
        );
        expect(foreign.status).toBe(404);
      }).pipe(Effect.provide(TestContext.TestContext))
  );
});
