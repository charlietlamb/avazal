import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { Harness } from "./support/harness";
import { posted, seeded } from "./support/mcp-edges-seed";

it.live(Harness, 120_000)("ledger mcp protocol edges", (it) => {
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
