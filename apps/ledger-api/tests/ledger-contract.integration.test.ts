import { expect } from "bun:test";
import { heldScopes } from "@avazal/ledger/api/caller";
import { MAX_KEYS } from "@avazal/ledger/schema/keys";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { MAX_BODY_BYTES } from "../src/routes/bounded-body";
import { Admin } from "./support/auth-tables";
import {
  client,
  Harness,
  MCP,
  type Send,
  workspaceSession,
} from "./support/harness";
import { addSource, appendEvents, call, mcp } from "./support/ledger-calls";

const MCP_TOOLS = [
  "entities_get",
  "events_search",
  "inbox_list",
  "people_find",
  "timeline_get",
  "work_list",
];

const ROOM = 3;
const RACERS = 12;
const SLOW_INSERTS = `
  drop trigger if exists slow_key on ledger.keys;
  create or replace function ledger.slow_key() returns trigger language plpgsql
    as $$ begin perform pg_sleep(0.3); return new; end $$;
  create trigger slow_key before insert on ledger.keys
    for each row execute function ledger.slow_key();`;

const FAST_INSERTS =
  "drop trigger slow_key on ledger.keys; drop function ledger.slow_key();";

const nested = (depth: number): unknown =>
  depth === 0 ? "deep" : { query: nested(depth - 1) };

const orgWithEvent = (email: string) =>
  Effect.gen(function* () {
    const session = yield* workspaceSession(email);
    yield* addSource(session.orgId);
    const actor = `slack:user:T1:U${session.userId.slice(5).toUpperCase()}`;
    const event = yield* appendEvents(session, [
      {
        type: "note.added",
        subject: `note:${email}`,
        title: email,
        actor,
        refs: [],
      },
    ]);
    return { ...session, event, actor };
  });

const raw = (send: Send, cookie: string, init: RequestInit) =>
  send("/v1/events.search", { method: "POST", ...init }, cookie);

const oversized = () =>
  new ReadableStream({
    start(controller) {
      const chunk = new TextEncoder().encode(" ".repeat(64 * 1024));
      for (let sent = 0; sent <= MAX_BODY_BYTES; sent += chunk.length) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });

it.live(Harness, 120_000)("ledger api contract", (it) => {
  it.effect("refuses hostile input with a typed error and no leak", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const own = yield* orgWithEvent("contract-own@ledger.test");
      const other = yield* orgWithEvent("contract-other@ledger.test");
      const json = { "content-type": "application/json" };
      const cases = [
        [
          "foreign event",
          "links.decide",
          {
            from: own.event,
            to: other.event,
            rel: "fixes",
            decision: "confirm",
          },
          404,
          "EventNotFound",
        ],
        [
          "self link",
          "links.decide",
          { from: own.event, to: own.event, rel: "fixes", decision: "confirm" },
          400,
          "HttpApiDecodeError",
        ],
        [
          "repeated scope",
          "keys.create",
          { name: "k", scopes: ["ledger:read", "ledger:read"] },
          400,
          "HttpApiDecodeError",
        ],
        ...[
          "   ",
          "\u200B\u200D",
          "\u202Eevil",
          "a\u2066b",
          "a\u200Fb",
          "\u115F\u1160",
          "\uFFA0",
          "\u2800",
          "\u0301",
          "\uFE0F\u034F",
        ].map(
          (name) =>
            [
              `key name ${JSON.stringify(name)}`,
              "keys.create",
              { name, scopes: ["ledger:read"] },
              400,
              "HttpApiDecodeError",
            ] as const
        ),
        [
          "year 0",
          "events.search",
          { from: "0000-01-01T00:00:00Z" },
          400,
          "HttpApiDecodeError",
        ],
        [
          "year 10000",
          "work.list",
          { to: "+010000-01-01T00:00:00Z" },
          400,
          "HttpApiDecodeError",
        ],
        ["NUL", "events.search", { query: "a\u0000b" }, 400, "BodyRejected"],
        ["deep body", "events.search", nested(200), 400, "BodyRejected"],
        [
          "huge text",
          "events.search",
          { query: 1, format: "x".repeat(50_000) },
          400,
          "HttpApiDecodeError",
        ],
      ] as const;
      for (const [label, name, body, status, tag] of cases) {
        const response = yield* call(send, name, body as object, own);
        expect([label, response.status, response.body._tag]).toEqual([
          label,
          status,
          tag,
        ]);
        expect(JSON.stringify(response.body).length).toBeLessThan(2000);
        expect(typeof response.body.hint).toBe("string");
      }
      const bodies = [
        ["bad JSON", { headers: json, body: "{" }],
        ["empty", { headers: json, body: "" }],
        [
          "text/plain",
          { headers: { "content-type": "text/plain" }, body: "{}" },
        ],
        [
          "json in a parameter",
          {
            headers: { "content-type": "text/plain; x=application/json" },
            body: "{}",
          },
        ],
        ["chunked 1 MB+", { headers: json, body: oversized(), duplex: "half" }],
      ] as const;
      for (const [label, init] of bodies) {
        const response = yield* raw(send, own.cookie, init as RequestInit);
        expect([label, response.status, response.body._tag]).toEqual([
          label,
          400,
          "BodyRejected",
        ]);
      }
    })
  );

  it.effect("keeps destructive and unbounded writes to their owners", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const admin = yield* Admin;
      const own = yield* orgWithEvent("contract-roles@ledger.test");
      yield* Effect.promise(() =>
        admin.execute(
          sql`insert into ledger.keys (org_id, id, kind, name, prefix, hash, scopes, created_by, created_at)
            select ${own.orgId}, 'key_' || lpad(n::text, 26, '0'), 'api', 'k', 'p', decode(md5(${own.orgId} || n), 'hex'), '{ledger:read}', ${own.userId}, now()
            from generate_series(1, ${MAX_KEYS - ROOM}) n`
        )
      );
      const raced = yield* Effect.acquireUseRelease(
        Effect.promise(() => admin.execute(sql.raw(SLOW_INSERTS))),
        () =>
          Effect.all(
            Array.from({ length: RACERS }, () =>
              call(
                send,
                "keys.create",
                { name: "k", scopes: ["ledger:read"] },
                own
              )
            ),
            { concurrency: "unbounded" }
          ),
        () => Effect.promise(() => admin.execute(sql.raw(FAST_INSERTS)))
      );
      expect(
        raced.map(({ status, body }) => `${status} ${body._tag ?? "ok"}`).sort()
      ).toEqual([
        ...new Array<string>(ROOM).fill("200 ok"),
        ...new Array<string>(RACERS - ROOM).fill("429 KeyQuotaReached"),
      ]);
      const listed = yield* call(send, "keys.list", {}, own);
      expect(listed.body.items.length).toBe(MAX_KEYS);
      yield* Effect.promise(() =>
        admin.execute(
          sql`update public.member set role = 'member' where user_id = ${own.userId}`
        )
      );
      const removed = yield* call(
        send,
        "sources.remove",
        { id: "src_api" },
        own
      );
      expect([removed.status, removed.body._tag]).toEqual([
        403,
        "AdminRequired",
      ]);
    })
  );

  it.effect("lists and invokes only the read tools over MCP", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const own = yield* orgWithEvent("contract-mcp@ledger.test");
      const created = yield* call(
        send,
        "keys.create",
        { name: "mcp", scopes: heldScopes("owner") },
        own
      );
      const key = created.body.secret as string;
      const listed = yield* mcp(send, key, "tools/list", {});
      expect(
        listed.body.result.tools
          .map(({ name }: { name: string }) => name)
          .sort()
      ).toEqual(MCP_TOOLS);
      for (const name of [
        "sources_rotateSecret",
        "links_decide",
        "keys_create",
        "people_merge",
      ]) {
        const refused = yield* mcp(send, key, "tools/call", {
          name,
          arguments: {},
        });
        expect([name, refused.body.result?.isError ?? true]).toEqual([
          name,
          true,
        ]);
      }
      const huge = yield* send(MCP, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key}`,
        },
        body: oversized(),
        duplex: "half",
      } as RequestInit);
      expect(huge.status).toBe(413);
    })
  );

  it.effect(
    "keeps people.directory inside the org and people.decide to admins",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const own = yield* orgWithEvent("contract-people@ledger.test");
        const other = yield* orgWithEvent("contract-people-other@ledger.test");
        const listed = yield* call(send, "people.directory", {}, own);
        const text = JSON.stringify(listed.body);
        expect([listed.status, text.includes(own.actor)]).toEqual([200, true]);
        expect(text).not.toContain(other.actor);
        expect(text).not.toContain(personOf(other.userId));
        for (const [operation, input] of [
          [
            "people.decide",
            {
              actor: other.actor,
              personId: personOf(other.userId),
              decision: "confirm",
            },
          ],
          [
            "people.link",
            { actor: own.actor, personId: personOf(other.userId) },
          ],
          [
            "people.link",
            {
              actor: "slack:user:T1:UNEVERSEEN",
              personId: personOf(own.userId),
            },
          ],
          [
            "people.unlink",
            { actor: other.actor, personId: personOf(own.userId) },
          ],
        ] as const) {
          const foreign = yield* call(send, operation, input, own);
          expect([operation, foreign.status, foreign.body._tag]).toEqual([
            operation,
            404,
            "JoinNotFound",
          ]);
        }
        const mine = personOf(own.userId);
        const merges = [
          { from: personOf(other.userId), into: mine },
          { from: "per_missing", into: mine },
          { from: mine, into: personOf(other.userId) },
          { from: mine, into: "per_fresh" },
        ];
        const refusals = new Set<string>();
        for (const pair of merges) {
          const merged = yield* call(send, "people.merge", pair, own);
          expect([pair, merged.status, merged.body._tag]).toEqual([
            pair,
            404,
            "PersonNotFound",
          ]);
          refusals.add(merged.body.hint);
        }
        expect(refusals.size).toBe(1);
        const unchanged = yield* call(send, "people.list", {}, own);
        expect(JSON.stringify(unchanged.body)).not.toContain(other.actor);
        expect(JSON.stringify(unchanged.body)).not.toContain("UNEVERSEEN");
        const narrowed = yield* call(
          send,
          "keys.create",
          {
            name: "w",
            scopes: heldScopes("owner").filter(
              (scope) => scope !== "ledger:read"
            ),
          },
          own
        );
        const refused = yield* call(
          send,
          "people.directory",
          {},
          { key: narrowed.body.secret }
        );
        expect([refused.status, refused.body._tag]).toEqual([
          403,
          "ScopeRequired",
        ]);
        const disabled = yield* call(
          send,
          "sources.update",
          { id: "src_api", enabled: false },
          own
        );
        expect(disabled.status).toBe(200);
        const hidden = yield* call(send, "people.directory", {}, own);
        expect(JSON.stringify(hidden.body)).not.toContain(own.actor);
        const admin = yield* Admin;
        yield* Effect.promise(() =>
          admin.execute(
            sql`update public.member set role = 'member' where user_id = ${own.userId}`
          )
        );
        const member = yield* call(
          send,
          "people.decide",
          {
            actor: own.actor,
            personId: personOf(own.userId),
            decision: "confirm",
          },
          own
        );
        expect(member.status).toBe(403);
      })
  );
});
