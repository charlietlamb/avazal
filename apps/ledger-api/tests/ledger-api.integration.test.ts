import { expect } from "bun:test";
import {
  PRODUCT_ORIGIN,
  ProductActivity,
} from "@avazal/config/product-activity";
import { TOKEN_BUDGET, tokensOf } from "@avazal/ledger/api/budget";
import { heldScopes } from "@avazal/ledger/api/caller";
import { mcpOperations, publicOperations } from "@avazal/ledger/api/catalog";
import { OPENAPI_PATH } from "@avazal/ledger/api/operation";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { LinkStore } from "@avazal/ledger/links/store/link-store";
import { IdentityAssertion } from "@avazal/ledger/schema/identity";
import { OrganizationId, PersonId } from "@avazal/ledger/schema/ids";
import { LinkAssertion } from "@avazal/ledger/schema/link";
import { personOf } from "@avazal/ledger/schema/person-of";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Admin } from "./support/auth-tables";
import {
  client,
  Harness,
  json,
  providerReturn,
  workspaceSession,
} from "./support/harness";
import { SITE } from "./support/harness-config";
import { addSource, appendEvents, call, mcp } from "./support/ledger-calls";

const PR = "pr:acme/app:1";
const TICKET = "ticket:ENG-1";
const LONG_TEXT = "the login page times out on mobile ".repeat(90);
const NOTES = 30;
const WORK = `wrk_${"a".repeat(26)}`;
const APPLIED_JOINS = 120;

const ASK = `ask_${"b".repeat(26)}`;
const ADDRESSEE = "slack:user:T1:U1";

const openWorkAndAsk = (
  { orgId, userId }: { readonly orgId: string; readonly userId: string },
  subject: string,
  event: string
) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() =>
      seqWrite(db, orgId, async (tx) => {
        const { rows } = await tx.execute(
          sql`select nextval('ledger.seq')::int as seq`
        );
        const seq = Number(rows[0]?.seq);
        await tx.execute(
          sql`insert into ledger.work_items (org_id, id, state, anchor, opened_at, last_at, seq) values (${orgId}, ${WORK}, 'open', ${subject}, now(), now(), ${seq})`
        );
        await tx.execute(
          sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq) values (${orgId}, ${subject}, ${WORK}, 'part_of', ${seq})`
        );
        await tx.execute(
          sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${orgId}, ${ADDRESSEE}, ${personOf(userId)}, 'verified', 1, true, ${seq})`
        );
        await tx.execute(
          sql`insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq) values (${orgId}, ${ASK}, ${subject}, ${ADDRESSEE}, 'slack:user:T1:U2', 'reply', 'mention', ${event}, ${event}, now(), ${seq})`
        );
        return { seq, result: seq };
      })
    )
  );

const seed = (orgId: string, userId: string) =>
  Effect.gen(function* () {
    yield* addSource(orgId);
    const id = yield* appendEvents(
      { orgId, userId },
      Array.from({ length: NOTES }, (_, n) => ({
        type: "note.added",
        subject: n === 0 ? PR : `note:${n}`,
        title: `Fix the login bug ${n}`,
        text: LONG_TEXT,
        refs: [],
      }))
    );
    const org = OrganizationId.make(orgId);
    const links = yield* Effect.forEach(
      [
        { to: TICKET, rel: "fixes", confidence: 0.9 },
        { to: "ticket:ENG-2", rel: "about", confidence: 0.4 },
      ],
      (link) =>
        Effect.orDie(
          Schema.decodeUnknown(LinkAssertion)({
            from: id,
            op: "assert",
            tier: "extracted",
            method: "rule",
            linkerVersion: "1.0",
            evidence: [{ eventId: id, field: "title" }],
            ...link,
          })
        )
    );
    yield* Effect.flatMap(LinkStore, (links_) =>
      links_.assert(org, links)
    ).pipe(Effect.orDie);
    yield* openWorkAndAsk({ orgId, userId }, PR, id);
    return id;
  });

const signedIn = (email: string) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(email);
    const event = yield* seed(session.orgId, session.userId);
    const keyOf = (scopes: readonly string[]) =>
      Effect.map(
        call(send, "keys.create", { name: "test", scopes }, session),
        (created) => {
          expect(created.status).toBe(200);
          expect(created.body.secret).toStartWith("avl_");
          return created.body as { secret: string; key: { id: string } };
        }
      );
    return { send, session, event, keyOf };
  });

const reads = (event: string, person: string) =>
  [
    ["events.search", { query: "login", limit: 50, format: "detailed" }],
    ["events.get", { id: event, format: "detailed" }],
    ["links.list", { event }],
    ["work.get", { ref: event }],
    ["timeline.get", { person }],
    ["people.find", { me: true }],
    ["people.find", { name: "ledger tester" }],
    ["entities.get", { ref: { kind: "event", id: event } }],
    ["entities.get", { ref: { kind: "work", id: WORK } }],
    ["entities.get", { ref: { kind: "ask", id: ASK } }],
    ["people.list", {}],
    ["people.directory", {}],
    ["people.suggestions", {}],
    ["members.list", {}],
    ["settings.get", {}],
    ["usage.get", {}],
    ["inbox.list", { group: "needsYou" }],
    ["inbox.counts", {}],
    ["inbox.get", { ask: ASK }],
  ] as const;

it.live(Harness, 120_000)("ledger api", (it) => {
  it.effect("serves every budgeted read within the response budget", () =>
    Effect.gen(function* () {
      const { send, session, event } = yield* signedIn("reads@ledger.test");
      for (const [name, body] of reads(event, personOf(session.userId))) {
        const response = yield* call(send, name, body, {
          ...session,
          budget: true,
        });
        expect([name, response.status]).toEqual([name, 200]);
        expect(tokensOf(response.body)).toBeLessThanOrEqual(TOKEN_BUDGET);
      }
    })
  );

  it.effect("serves a dashboard session the whole page it asked for", () =>
    Effect.gen(function* () {
      const { send, session } = yield* signedIn("pages@ledger.test");
      const { status, body } = yield* call(
        send,
        "events.search",
        { query: "login", limit: 50, format: "detailed" },
        session
      );
      expect([status, body.items.length, body.hint]).toEqual([
        200,
        NOTES,
        undefined,
      ]);
    })
  );

  it.effect("counts only authorized, successful Inbox updates", () =>
    Effect.gen(function* () {
      const events: string[] = [];
      const { send, session } = yield* signedIn("analytics@ledger.test").pipe(
        Effect.provideService(ProductActivity, {
          track: (action) =>
            Effect.asVoid(Effect.sync(() => events.push(action))),
        })
      );
      const headers = {
        origin: PRODUCT_ORIGIN,
        "sec-fetch-site": "same-origin",
      };
      const mark = (ask: string, cookie?: string) =>
        send("/v1/inbox.mark", json({ ask, mark: "done" }, headers), cookie);
      expect((yield* mark(ASK)).status).toBe(401);
      expect(
        (yield* mark(`ask_${"c".repeat(26)}`, session.cookie)).status
      ).toBe(404);
      expect(
        (yield* send(
          "/v1/inbox.seen",
          json({ asks: [ASK] }, headers),
          session.cookie
        )).status
      ).toBe(200);
      expect(events).toEqual([]);
      expect((yield* mark(ASK, session.cookie)).status).toBe(200);
      expect(
        (yield* send(
          "/v1/inbox.unmark",
          json({ ask: ASK }, headers),
          session.cookie
        )).status
      ).toBe(200);
      expect(events).toEqual(["inbox_updated", "inbox_updated"]);
    }).pipe(Effect.scoped)
  );

  it.effect("serves the asks addressed to the viewer in the inbox", () =>
    Effect.gen(function* () {
      const { send, session } = yield* signedIn("inbox@ledger.test");
      const counts = yield* call(send, "inbox.counts", {}, session);
      expect(counts.body).toEqual({ needsYou: 1, waiting: 0, hidden: 0 });
      const { body } = yield* call(
        send,
        "inbox.list",
        { group: "needsYou" },
        session
      );
      expect(body.items).toMatchObject([
        {
          ask: ASK,
          shownAs: "reply",
          chain: { id: WORK },
          exit: "replyOrShip",
        },
      ]);
      expect(body.counts).toEqual(counts.body);
      const work = yield* call(
        send,
        "entities.get",
        { ref: { kind: "work", id: WORK } },
        session
      );
      expect(work.body.entity).toMatchObject({
        key: PR,
        waiting: [{ ask: ASK, stage: "needsYou", addressee: {} }],
      });
      const asked = yield* call(
        send,
        "entities.get",
        { ref: { kind: "ask", id: ASK } },
        session
      );
      expect(asked.body.entity).toMatchObject({
        item: { ask: ASK, chain: { id: WORK } },
        thread: expect.any(Array),
      });
    })
  );

  it.effect(
    "ranks the work-level link first and carries tier, rule, confidence and evidence on every link",
    () =>
      Effect.gen(function* () {
        const { send, session, event } = yield* signedIn("links@ledger.test");
        const { body } = yield* call(send, "links.list", { event }, session);
        expect(body.items.map((link: { rel: string }) => link.rel)).toEqual([
          "about",
          "implements",
        ]);
        for (const link of body.items) {
          expect(link.tier).toBe("extracted");
          expect(link.basis).toBe("rule");
          expect(typeof link.confidence).toBe("number");
          expect(link.evidence[0]).toMatchObject({
            _tag: "quoted",
            eventId: event,
            field: "title",
          });
        }
        const work = yield* call(send, "work.get", { ref: event }, session);
        for (const link of [...work.body.links, ...work.body.suggestions]) {
          expect(typeof link.tier).toBe("string");
        }
      })
  );

  it.effect(
    "lets a person confirm, reject and undo a link, and their decision outranks the machine",
    () =>
      Effect.gen(function* () {
        const { send, session, event } = yield* signedIn("decide@ledger.test");
        const decide = (decision: string) =>
          call(
            send,
            "links.decide",
            { from: event, to: TICKET, rel: "fixes", decision },
            session
          );
        const tierOf = Effect.map(
          call(send, "links.list", { event }, session),
          ({ body }) =>
            body.items.find((link: { to: string }) => link.to === TICKET)?.tier
        );
        expect((yield* decide("confirm")).body.outcome._tag).toBe("logged");
        expect(yield* tierOf).toBe("confirmed");
        expect((yield* decide("confirm")).body.outcome._tag).toBe("skipped");
        yield* decide("reject");
        expect(yield* tierOf).toBeUndefined();
        const machine = yield* Effect.orDie(
          Schema.decodeUnknown(LinkAssertion)({
            from: event,
            to: TICKET,
            rel: "fixes",
            op: "assert",
            tier: "extracted",
            confidence: 0.99,
            method: "rule",
            linkerVersion: "2.0",
            evidence: [],
          })
        );
        yield* Effect.flatMap(LinkStore, (store) =>
          store.assert(OrganizationId.make(session.orgId), [machine])
        ).pipe(Effect.orDie);
        expect(yield* tierOf).toBeUndefined();
        yield* decide("undo");
        expect(yield* tierOf).toBe("extracted");
      })
  );

  it.effect(
    "authenticates avl_ keys, keeps person-only operations from them and stops revoked keys",
    () =>
      Effect.gen(function* () {
        const { send, session, keyOf } = yield* signedIn("keys@ledger.test");
        const key = yield* keyOf(["ledger:read"]);
        const auth = { key: key.secret };
        expect((yield* call(send, "members.list", {}, auth)).status).toBe(200);
        for (const operation of ["keys.list", "apps.list"]) {
          const refused = yield* call(send, operation, {}, auth);
          expect([refused.status, refused.body._tag]).toEqual([
            403,
            "PersonRequired",
          ]);
        }
        const apps = yield* call(send, "apps.list", {}, session);
        expect([apps.status, apps.body.items]).toEqual([200, []]);
        expect(
          (yield* call(send, "keys.list", {}, session)).body.items.map(
            (item: { id: string }) => item.id
          )
        ).toContain(key.key.id);
        expect(
          (yield* call(send, "keys.revoke", { id: key.key.id }, session)).status
        ).toBe(200);
        const revoked = yield* call(send, "members.list", {}, auth);
        expect([revoked.status, revoked.body._tag]).toEqual([
          401,
          "KeyRequired",
        ]);
        const anonymous = yield* call(send, "members.list", {}, {});
        expect(anonymous.status).toBe(401);
        const forged = yield* call(send, "members.list", {}, { key: "avl_x" });
        expect(forged.status).toBe(401);
      })
  );

  it.effect("refuses each scoped operation to a key without its scope", () =>
    Effect.gen(function* () {
      const { send, keyOf } = yield* signedIn("scopes@ledger.test");
      const held = heldScopes("owner");
      const scoped = publicOperations().filter(
        (operation) => operation.scope !== null
      );
      expect(scoped.length).toBeGreaterThan(10);
      for (const scope of new Set(scoped.map((operation) => operation.scope))) {
        const key = yield* keyOf(held.filter((other) => other !== scope));
        for (const operation of scoped.filter((o) => o.scope === scope)) {
          const refused = yield* send(
            operation.path,
            json({}, { authorization: `Bearer ${key.secret}` })
          );
          expect([operation.name, refused.status, refused.body]).toEqual([
            operation.name,
            403,
            expect.objectContaining({ _tag: "ScopeRequired", scope }),
          ]);
        }
      }
    })
  );

  it.effect(
    "refuses every non-exact spelling of a scoped or person-only path",
    () =>
      Effect.gen(function* () {
        const { send, session, keyOf } = yield* signedIn("paths@ledger.test");
        const key = yield* keyOf(["triggers:write"]);
        const guarded = publicOperations().filter(
          (operation) => operation.scope !== null || operation.personOnly
        );
        const variants = (path: string) => {
          const name = path.slice("/v1/".length);
          return [
            `${path}/`,
            `/v1//${name}`,
            `/v1/${name[0]?.toUpperCase()}${name.slice(1)}`,
            `/V1/${name}`,
            `/v1/${name.replace(".", "%2E")}`,
            `/v1/${name.replace(".", "%2e")}`,
          ];
        };
        for (const operation of guarded) {
          for (const auth of [{ key: key.secret }, session]) {
            for (const path of variants(operation.path)) {
              const response = yield* send(
                path,
                json(
                  {},
                  "key" in auth ? { authorization: `Bearer ${auth.key}` } : {}
                ),
                "cookie" in auth ? auth.cookie : undefined
              );
              expect([path, response.status]).toEqual([path, 404]);
            }
          }
          const exact = yield* send(
            operation.path,
            json({}, { authorization: `Bearer ${key.secret}` })
          );
          expect([operation.name, exact.status]).toEqual([
            operation.name,
            operation.scope === "triggers:write" ? 400 : 403,
          ]);
        }
      })
  );

  it.effect(
    "merges every applied join in one step, leaves suggestions and refuses a self-merge",
    () =>
      Effect.gen(function* () {
        const { send, session } = yield* signedIn("merge@ledger.test");
        const admin = yield* Admin;
        const from = PersonId.make("per_merge_from");
        const into = PersonId.make("per_merge_into");
        const joins = yield* Effect.orDie(
          Schema.decodeUnknown(Schema.Array(IdentityAssertion))([
            ...Array.from({ length: APPLIED_JOINS }, (_, n) => ({
              actor: `github:login:merge-${n}`,
              personId: from,
              op: "assert",
              tier: "verified",
              confidence: 1,
              method: "rule",
            })),
            {
              actor: "github:login:merge-into",
              personId: into,
              op: "assert",
              tier: "verified",
              confidence: 1,
              method: "rule",
            },
            {
              actor: "slack:user:suggested",
              personId: from,
              op: "assert",
              tier: "inferred",
              confidence: 0.6,
              method: "rule",
            },
          ])
        );
        yield* Effect.flatMap(LinkStore, (store) =>
          store.identify(OrganizationId.make(session.orgId), joins)
        ).pipe(Effect.orDie);
        const self = yield* call(
          send,
          "people.merge",
          { from, into: from },
          session
        );
        expect(self.status).toBe(400);
        const merged = yield* call(
          send,
          "people.merge",
          { from, into },
          session
        );
        expect([merged.status, merged.body.moved]).toEqual([
          200,
          APPLIED_JOINS,
        ]);
        const { rows } = yield* Effect.promise(() =>
          admin.execute(
            sql`select person_id as "personId", tier, applied, count(*)::int as count from ledger.identities where org_id = ${session.orgId} and person_id in (${from}, ${into}) and until_seq is null group by 1, 2, 3 order by 1, 2`
          )
        );
        expect(rows).toEqual([
          { personId: from, tier: "inferred", applied: false, count: 1 },
          {
            personId: from,
            tier: "rejected",
            applied: false,
            count: APPLIED_JOINS,
          },
          {
            personId: into,
            tier: "confirmed",
            applied: true,
            count: APPLIED_JOINS,
          },
          { personId: into, tier: "verified", applied: true, count: 1 },
        ]);
      })
  );

  it.effect(
    "keeps an event with oversized data under the response budget",
    () =>
      Effect.gen(function* () {
        const { send, session } = yield* signedIn("oversized@ledger.test");
        const id = yield* appendEvents(session, [
          {
            type: "note.added",
            subject: "note:oversized",
            title: "Oversized payload",
            text: LONG_TEXT,
            data: { blob: "x".repeat(60_000) },
            refs: [],
          },
        ]);
        const got = yield* call(
          send,
          "events.get",
          { id, format: "detailed" },
          session
        );
        expect(got.status).toBe(200);
        expect(got.body.data).toBeUndefined();
        expect(typeof got.body.hint).toBe("string");
        expect(tokensOf(got.body)).toBeLessThanOrEqual(TOKEN_BUDGET);
        const page = yield* call(
          send,
          "events.search",
          { query: "oversized", limit: 1, format: "detailed" },
          session
        );
        expect(page.body.items.map((item: { id: string }) => item.id)).toEqual([
          id,
        ]);
        expect(tokensOf(page.body)).toBeLessThanOrEqual(TOKEN_BUDGET);
      })
  );

  it.effect("refuses a key more scopes than its creator holds", () =>
    Effect.gen(function* () {
      const { send, keyOf } = yield* signedIn("escalate@ledger.test");
      const admin = yield* Admin;
      const { secret } = yield* keyOf(["ledger:read"]);
      yield* Effect.promise(() =>
        admin.execute(
          sql`update member set role = 'member' where user_id in (select user_id from member m join "user" u on u.id = m.user_id where u.email = 'escalate@ledger.test')`
        )
      );
      const linked = yield* call(send, "people.merge", {}, { key: secret });
      expect(linked.status).toBe(403);
    })
  );

  it.effect("refuses a session cookie sent from another site", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const { cookie } = yield* workspaceSession("forged@ledger.test");
      const search = (headers: Record<string, string>) =>
        Effect.map(
          send("/v1/events.search", json({ query: "x" }, headers), cookie),
          ({ status }) => status
        );
      expect(yield* search({ origin: "https://evil.example" })).toBe(401);
      expect(yield* search({ "sec-fetch-site": "cross-site" })).toBe(401);
      expect(yield* search({ "sec-fetch-site": "same-site" })).toBe(401);
      expect(yield* search(providerReturn.headers)).toBe(401);
      expect(yield* search({ origin: SITE })).toBe(200);
      expect(yield* search({})).toBe(200);
    })
  );

  it.effect("keeps a removed member's keys dead after a re-invite", () =>
    Effect.gen(function* () {
      const { send, session, keyOf } = yield* signedIn("rejoin@ledger.test");
      const admin = yield* Admin;
      const { secret } = yield* keyOf(["ledger:read"]);
      const search = (key: string) =>
        Effect.map(
          call(send, "events.search", { query: "rejoin" }, { key }),
          ({ status }) => status
        );
      expect(yield* search(secret)).toBe(200);
      yield* Effect.promise(() =>
        admin.execute(
          sql`with removed as (delete from member where user_id = ${session.userId} returning organization_id, user_id, role)
            insert into member (id, organization_id, user_id, role, created_at)
            select 'mem_rejoin', organization_id, user_id, role, now() from removed`
        )
      );
      expect(yield* search(secret)).toBe(401);
      const fresh = yield* keyOf(["ledger:read"]);
      expect(yield* search(fresh.secret)).toBe(200);
    })
  );

  it.effect(
    "answers every read over MCP exactly as over REST, with a tier on every link",
    () =>
      Effect.gen(function* () {
        const { send, session, event, keyOf } =
          yield* signedIn("mcp@ledger.test");
        const { secret } = yield* keyOf(heldScopes("owner"));
        const tools = mcpOperations().map(({ name }) => name);
        const served = reads(event, personOf(session.userId)).filter(([name]) =>
          tools.includes(name.replace(".", "_"))
        );
        expect(served.length).toBe(8);
        expect(new Set(served.map(([name]) => name)).size).toBe(5);
        for (const [name, body] of served) {
          const rest = yield* call(send, name, body, {
            key: secret,
            budget: true,
          });
          const result = (yield* mcp(send, secret, "tools/call", {
            name: name.replace(".", "_"),
            arguments: body,
          })).body.result;
          const answer = JSON.parse(result.content[0].text);
          expect([name, result.isError, answer]).toEqual([
            name,
            false,
            rest.body,
          ]);
          expect(tokensOf(answer)).toBeLessThanOrEqual(TOKEN_BUDGET);
          expect([name, answer.items?.length]).not.toEqual(["inbox.list", 0]);
          for (const link of [
            ...(answer.links ?? []),
            ...(answer.suggestions ?? []),
            ...(name === "links.list" ? answer.items : []),
          ]) {
            expect([name, typeof link.tier]).toEqual([name, "string"]);
          }
        }
      })
  );

  it.effect("returns the filtered work.list page unchanged through MCP", () =>
    Effect.gen(function* () {
      const { send, keyOf } = yield* signedIn("mcp-work@ledger.test");
      const { secret } = yield* keyOf(["ledger:read"]);
      const args = { board: "todo", limit: 1 };
      const rpc = yield* call(send, "work.list", args, { key: secret });
      expect(rpc.status).toBe(200);
      expect(rpc.body).toMatchObject({
        items: [
          { item: { id: WORK }, title: "Fix the login bug 0", board: "todo" },
        ],
        nextCursor: null,
      });
      const tool = yield* mcp(send, secret, "tools/call", {
        name: "work_list",
        arguments: args,
      });
      expect(tool.body.result.isError).toBe(false);
      expect(JSON.parse(tool.body.result.content[0].text)).toEqual(rpc.body);
    })
  );

  it.effect(
    "hides and refuses each scoped tool to a key without its scope",
    () =>
      Effect.gen(function* () {
        const { send, keyOf } = yield* signedIn("mcp-scopes@ledger.test");
        const held = heldScopes("owner");
        const scoped = mcpOperations().filter(({ scope }) => scope !== null);
        for (const scope of new Set(
          scoped.map((operation) => operation.scope)
        )) {
          const { secret } = yield* keyOf(
            held.filter((other) => other !== scope)
          );
          const listed = (yield* mcp(send, secret, "tools/list", {})).body
            .result.tools as { name: string }[];
          for (const { name } of scoped.filter((o) => o.scope === scope)) {
            expect(listed.map((tool) => tool.name)).not.toContain(name);
            const refused = yield* mcp(send, secret, "tools/call", {
              name,
              arguments: {},
            });
            expect([name, refused.body.result?.isError ?? true]).toEqual([
              name,
              true,
            ]);
          }
        }
      })
  );

  it.effect("publishes every operation in its OpenAPI document", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const { status, body } = yield* send(OPENAPI_PATH);
      expect(status).toBe(200);
      expect(Object.keys(body.paths).sort()).toEqual(
        publicOperations()
          .map((operation) => operation.path)
          .sort()
      );
    })
  );

  it.effect("answers health checks with the build revision", () =>
    Effect.gen(function* () {
      const send = yield* client;
      expect((yield* send("/healthz")).status).toBe(200);
      const deep = yield* send("/healthz/deep");
      expect([deep.status, deep.body]).toEqual([
        200,
        {
          ok: true,
          revision: "development",
          database: true,
          kms: true,
          jev: {
            configured: false,
            keyPrefix: null,
            model: null,
            lastOk: null,
            lastError: null,
          },
        },
      ]);
    })
  );
});
