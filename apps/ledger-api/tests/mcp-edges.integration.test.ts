import { expect } from "bun:test";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { Harness } from "./support/harness";
import { call, mcp } from "./support/ledger-calls";
import { SEAN, seeded } from "./support/mcp-edges-seed";

it.live(Harness, 120_000)("ledger mcp tool edges", (it) => {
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
});
