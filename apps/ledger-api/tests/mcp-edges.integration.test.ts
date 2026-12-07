import { expect } from "bun:test";
import { heldScopes } from "@avazal/ledger/api/caller";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  client,
  Harness,
  MCP,
  type Send,
  workspaceSession,
} from "./support/harness";
import { addSource, appendEvents, call, mcp } from "./support/ledger-calls";

const SEAN = "slack:user:T1:U1";
const ZOE = "slack:user:T1:U2";

const seeded = (email: string) =>
  Effect.gen(function* () {
    const send = yield* client;
    const session = yield* workspaceSession(email);
    yield* addSource(session.orgId);
    yield* appendEvents(
      session,
      [
        [SEAN, "Seán O'Brien"],
        [ZOE, "Zoë Ádám"],
      ].map(([actor, actorName], index) => ({
        type: "slack.message.posted",
        subject: `slack:T1:C1:${index}.0`,
        title: "hello",
        actor,
        data: { actorName },
        refs: [],
      }))
    );
    const created = yield* call(
      send,
      "keys.create",
      { name: "edges", scopes: heldScopes("owner") },
      session
    );
    const key = created.body.secret as string;
    return {
      send,
      session,
      key,
      rpc: (method: string, params: object) => mcp(send, key, method, params),
    };
  });

const posted = (send: Send, key: string, body: string) =>
  send(MCP, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${key}`,
    },
    body,
  });

it.live(Harness, 120_000)("ledger mcp edges", (it) => {
  it.effect("people_find folds accents on both sides", () =>
    Effect.gen(function* () {
      const { rpc } = yield* seeded("edges-accents@ledger.test");
      for (const [query, name] of [
        ["sean", "Seán O'Brien"],
        ["SEÁN o'brien", "Seán O'Brien"],
        ["zoe adam", "Zoë Ádám"],
        ["ｚｏｅ", "Zoë Ádám"],
      ]) {
        const found = yield* rpc("tools/call", {
          name: "people_find",
          arguments: { name: query },
        });
        const result = JSON.parse(found.body.result.content[0].text);
        expect([
          query,
          result.people.map((p: { name: string }) => p.name),
        ]).toEqual([query, [name]]);
      }
      for (const literal of ["%", "_", "\\", ".*"]) {
        const found = yield* rpc("tools/call", {
          name: "people_find",
          arguments: { name: literal },
        });
        expect([
          literal,
          JSON.parse(found.body.result.content[0].text).people,
        ]).toEqual([literal, []]);
      }
    })
  );

  it.effect("tells an unknown tool apart from one the key can't use", () =>
    Effect.gen(function* () {
      const { send, session, rpc } = yield* seeded("edges-tools@ledger.test");
      for (const name of ["events_get", "inbox_counts", "nope"]) {
        const { body } = yield* rpc("tools/call", { name, arguments: {} });
        expect([name, body.error.code, body.error.message]).toEqual([
          name,
          -32_602,
          `MCP error -32602: Unknown tool ${name}`,
        ]);
      }
      const narrowed = yield* call(
        send,
        "keys.create",
        { name: "narrow", scopes: ["links:decide"] },
        session
      );
      const denied = yield* mcp(send, narrowed.body.secret, "tools/call", {
        name: "people_find",
        arguments: { me: true },
      });
      expect(denied.body.error).toEqual({
        code: -32_602,
        message:
          "MCP error -32602: Tool people_find is not available to this key",
      });
    })
  );

  it.effect("refuses malformed tools/call params as invalid params", () =>
    Effect.gen(function* () {
      const { rpc } = yield* seeded("edges-params@ledger.test");
      for (const params of [
        { name: "people_find", arguments: null },
        { name: "people_find", arguments: [] },
        { name: "people_find", arguments: "me" },
        { arguments: {} },
        { name: null, arguments: {} },
      ]) {
        const { body } = yield* rpc("tools/call", params);
        expect([params, body.error.code]).toEqual([params, -32_602]);
        expect(body.error.message.length).toBeLessThan(160);
        expect(body.error.message).not.toContain("invalid_type");
      }
    })
  );

  it.effect("rejects mutually exclusive tool inputs", () =>
    Effect.gen(function* () {
      const { rpc, session } = yield* seeded("edges-exclusive@ledger.test");
      for (const [name, args] of [
        ["people_find", { name: "sean", actor: SEAN }],
        ["people_find", { me: true, actor: SEAN }],
        ["timeline_get", { person: personOf(session.userId), actor: SEAN }],
      ] as const) {
        const { body } = yield* rpc("tools/call", { name, arguments: args });
        expect([name, args, body.result.isError]).toEqual([name, args, true]);
        expect(JSON.parse(body.result.content[0].text)._tag).toBe(
          "HttpApiDecodeError"
        );
      }
    })
  );

  it.effect("refuses duplicate JSON keys like the RPC routes", () =>
    Effect.gen(function* () {
      const { send, key, session } = yield* seeded("edges-dupes@ledger.test");
      const duplicated = yield* posted(
        send,
        key,
        '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"people_find","arguments":{"name":"zoe","name":"sean"}}}'
      );
      expect([duplicated.status, duplicated.body.error?.code]).toEqual([
        400, -32_600,
      ]);
      expect(duplicated.body.error.message).toContain("name");
      const escaped = yield* posted(
        send,
        key,
        '{"jsonrpc":"2.0","id":1,"method":"tools/list","\\u006dethod":"x"}'
      );
      expect(escaped.status).toBe(400);
      const nested = yield* posted(
        send,
        key,
        '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"people_find","arguments":{"name":"a, \\"name\\": b"}}}'
      );
      expect(nested.status).toBe(200);
      const rest = yield* send(
        "/v1/people.find",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: '{"name":"zoe","name":"sean"}',
        },
        session.cookie
      );
      expect([rest.status, rest.body._tag]).toEqual([400, "BodyRejected"]);
    })
  );
});
