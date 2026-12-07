import { expect } from "bun:test";
import { publicOperations } from "@avazal/ledger/api/catalog";
import { it } from "@avazal/testing/effect-test";
import { HttpApp } from "@effect/platform";
import { Effect } from "effect";
import { AUTH_PATH, LedgerApiConfig } from "../src/config";
import { routeLedger } from "../src/ledger-mount";
import { makeRouter } from "../src/router";
import {
  API,
  API_HOST,
  Harness,
  RESOURCE_METADATA,
  SITE,
} from "./support/harness";

const ISSUER = `${SITE}${AUTH_PATH}`;
const LEGACY = "https://ledger.avazal.com";

const mounted = Effect.gen(function* () {
  const handle = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<never>())(
    yield* makeRouter
  );
  const route = routeLedger(yield* LedgerApiConfig, handle);
  return (url: string, init: RequestInit = {}) =>
    Effect.promise(async () => {
      const response = await route(new Request(url, init));
      return response === undefined
        ? ("workspace" as const)
        : {
            status: response.status,
            headers: response.headers,
            text: await response.text(),
          };
    });
});

const search = { method: "POST", body: "{}" };

it.live(Harness, 120_000)("ledger mount", (it) => {
  it.effect("serves the Ledger catalog under /ledger on the API host", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      const openapi = yield* send(`${API}/v1/openapi.json`);
      if (openapi === "workspace") {
        throw new Error("openapi stayed on the workspace");
      }
      expect(openapi.status).toBe(200);
      expect(JSON.parse(openapi.text).servers).toEqual([{ url: API }]);
      expect(Object.keys(JSON.parse(openapi.text).paths).sort()).toEqual(
        publicOperations()
          .map(({ path }) => path)
          .sort()
      );
      const overCap = yield* send(`${API}/v1/events.search`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: new Blob([new Uint8Array(1_100_000)]).stream(),
        duplex: "half",
      } as RequestInit);
      expect(overCap).toMatchObject({ status: 400 });
      const read = yield* send(`${API}/v1/events.search`, search);
      expect(read).toMatchObject({ status: 401 });
      expect(read !== "workspace" && JSON.parse(read.text)._tag).toBe(
        "KeyRequired"
      );
      expect(yield* send(`${API}/healthz`)).toMatchObject({
        status: 200,
        text: "ok",
      });
    })
  );

  it.effect("leaves bare Workspace paths on the API host alone", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      for (const path of [
        "/v1/events.search",
        "/mcp",
        "/webhooks/in/src_x",
        "/webhooks/slack/events",
        "/healthz/deep",
        "/.well-known/oauth-protected-resource/mcp",
        "/.well-known/oauth-protected-resource",
        "/ledgers/v1/events.search",
      ]) {
        expect(yield* send(`${API_HOST}${path}`, search), path).toBe(
          "workspace"
        );
      }
    })
  );

  it.effect("advertises only the Ledger MCP resource and issuer", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      const metadata = yield* send(RESOURCE_METADATA);
      if (metadata === "workspace") {
        throw new Error("metadata stayed on the workspace");
      }
      expect(JSON.parse(metadata.text)).toMatchObject({
        resource: `${API}/mcp`,
        authorization_servers: [ISSUER],
      });
      const challenge = yield* send(`${API}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      expect(challenge).toMatchObject({ status: 401 });
      expect(
        challenge !== "workspace" && challenge.headers.get("www-authenticate")
      ).toBe(`Bearer resource_metadata="${RESOURCE_METADATA}"`);
      for (const variant of [
        "/MCP",
        "//mcp",
        "/mcp/",
        "/%6dcp",
        "/%6Dcp",
        "/mcp;",
        "/mcp;x=1",
        "/v1/events.search;x",
        "/V1/events.search",
        "/v1//events.search",
        "/%761/events.search",
      ]) {
        expect(
          yield* send(`${API}${variant}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "tools/list",
            }),
          }),
          variant
        ).toMatchObject({ status: 404 });
      }
      expect(yield* send(`${API}/v1/openapi.json;x`)).toMatchObject({
        status: 404,
      });
      const oversized = new Blob([new Uint8Array(1_100_000)]).stream();
      expect(
        yield* send(`${API}/mcp`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: oversized,
          duplex: "half",
        } as RequestInit)
      ).toMatchObject({ status: 413 });
    })
  );

  it.effect("refuses webhook bodies over 1 MB on both hosts", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      const huge = new Uint8Array(1_100_000);
      for (const base of [API, LEGACY]) {
        for (const path of [
          "/webhooks/in/src_huge",
          "/webhooks/slack/events",
        ]) {
          for (const body of [huge, new Blob([huge]).stream()]) {
            expect(
              yield* send(`${base}${path}`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body,
                duplex: "half",
              } as RequestInit),
              `${base}${path}`
            ).toMatchObject({ status: 413 });
          }
        }
      }
    })
  );

  it.effect("keeps the legacy host serving everything but the old MCP", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      expect(yield* send(`${LEGACY}/v1/openapi.json`)).toMatchObject({
        status: 200,
      });
      expect(yield* send(`${LEGACY}/v1/events.search`, search)).toMatchObject({
        status: 401,
      });
      expect(yield* send(`${LEGACY}/healthz`)).toMatchObject({ status: 200 });
      for (const retired of [
        "/mcp",
        "/mcp/",
        "//mcp",
        "/MCP",
        "/%6dcp",
        "/.well-known/oauth-protected-resource/mcp",
      ]) {
        expect(
          yield* send(`${LEGACY}${retired}`, search),
          retired
        ).toMatchObject({ status: 404 });
      }
    })
  );
});
