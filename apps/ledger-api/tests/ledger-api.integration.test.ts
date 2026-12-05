import { expect } from "bun:test";
import { TOKEN_BUDGET, tokensOf } from "@avazal/ledger/api/budget";
import { heldScopes } from "@avazal/ledger/api/caller";
import { publicOperations } from "@avazal/ledger/api/catalog";
import { OPENAPI_PATH } from "@avazal/ledger/api/operation";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { LinkStore } from "@avazal/ledger/links/store/link-store";
import { OrganizationId } from "@avazal/ledger/schema/ids";
import { LinkAssertion } from "@avazal/ledger/schema/link";
import { personOf } from "@avazal/ledger/schema/person-of";
import { AppendRequest } from "@avazal/ledger/store/append-request";
import { EventStore } from "@avazal/ledger/store/event-store";
import { Viewer } from "@avazal/ledger/store/viewer";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { Admin } from "./support/auth-tables";
import {
  client,
  Harness,
  json,
  type Send,
  workspaceSession,
} from "./support/harness";

const SOURCE = "src_api";
const PR = "pr:acme/app:1";
const TICKET = "ticket:ENG-1";
const LONG_TEXT = "the login page times out on mobile ".repeat(90);
const NOTES = 30;
const WORK = `wrk_${"a".repeat(26)}`;

const openWork = (orgId: string, subject: string) =>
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
        return { seq, result: seq };
      })
    )
  );

const call = (
  send: Send,
  name: string,
  body: object,
  auth: { readonly cookie?: string; readonly key?: string }
) =>
  send(
    `/v1/${name}`,
    json(body, auth.key ? { authorization: `Bearer ${auth.key}` } : {}),
    auth.cookie
  );

const seed = (orgId: string, userId: string) =>
  Effect.gen(function* () {
    const admin = yield* Admin;
    yield* Effect.promise(() =>
      admin.execute(
        sql`insert into ledger.sources (org_id, id, kind, name, created_by, granted_at, created_at) values (${orgId}, ${SOURCE}, 'generic', ${SOURCE}, 'test', now(), now())`
      )
    );
    const request = yield* Effect.orDie(
      Schema.decodeUnknown(AppendRequest)({
        sourceId: SOURCE,
        mode: "live",
        items: Array.from({ length: NOTES }, (_, n) => ({
          refTier: "asserted",
          basis: "writer",
          event: {
            type: "note.added",
            subject: n === 0 ? PR : `note:${n}`,
            title: `Fix the login bug ${n}`,
            text: LONG_TEXT,
            refs: [],
          },
        })),
      })
    );
    const store = yield* EventStore;
    const org = OrganizationId.make(orgId);
    const written = yield* store
      .append(org, request)
      .pipe(
        Effect.provideService(Viewer, { orgId: org, principal: userId }),
        Effect.orDie
      );
    const id = written.flatMap((item) =>
      item._tag === "rejected" ? [] : [item.event.id]
    )[0];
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
    yield* openWork(orgId, PR);
    return id ?? "";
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
    ["people.list", {}],
    ["people.suggestions", {}],
    ["members.list", {}],
    ["settings.get", {}],
    ["usage.get", {}],
  ] as const;

it.live(Harness, 120_000)("ledger api", (it) => {
  it.effect(
    "serves every read to a Workspace session within the response budget",
    () =>
      Effect.gen(function* () {
        const { send, session, event } = yield* signedIn("reads@ledger.test");
        for (const [name, body] of reads(event, personOf(session.userId))) {
          const response = yield* call(send, name, body, session);
          expect([name, response.status]).toEqual([name, 200]);
          expect(tokensOf(response.body)).toBeLessThanOrEqual(TOKEN_BUDGET);
        }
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
          "fixes",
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
        const listed = yield* call(send, "keys.list", {}, auth);
        expect([listed.status, listed.body._tag]).toEqual([
          403,
          "PersonRequired",
        ]);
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
        { ok: true, revision: "development", database: true, kms: true },
      ]);
    })
  );
});
