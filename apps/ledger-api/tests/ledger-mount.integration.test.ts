import { expect } from "bun:test";
import { publicOperations } from "@avazal/ledger/api/catalog";
import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import { it } from "@avazal/testing/effect-test";
import { HttpApp } from "@effect/platform";
import { Effect } from "effect";
import { AUTH_PATH } from "../src/config";
import { routeLedger } from "../src/ledger-mount";
import { makeRouter } from "../src/router";
import { Harness, RESOURCE_METADATA } from "./support/harness";
import { API, SITE } from "./support/harness-config";

const ISSUER = `${SITE}${AUTH_PATH}`;

const mounted = Effect.gen(function* () {
  const handle = HttpApp.toWebHandlerRuntime(yield* Effect.runtime<never>())(
    yield* makeRouter
  );
  const route = routeLedger(handle);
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
const toolsList = {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
};

it.live(Harness, 120_000)("ledger mount", (it) => {
  it.effect("serves the Ledger catalog at the root of the API host", () =>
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
    })
  );

  it.effect("leaves Workspace paths on the API host alone", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      for (const path of [
        "/workspace/mcp",
        "/workspace/v1/me.get",
        "/v1/health",
        "/v1/work/items",
        "/healthz",
        "/healthz/deep",
        "/webhooks/slack/events",
        "/webhooks/github/events",
        "/api/auth/get-session",
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/workspace/mcp",
        "/ledgers/v1/events.search",
      ]) {
        expect(yield* send(`${API}${path}`, search), path).toBe("workspace");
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
      const challenge = yield* send(`${API}/mcp`, toolsList);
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
        "/v1/openapi.json;x",
      ]) {
        expect(yield* send(`${API}${variant}`, toolsList), variant).toBe(
          "workspace"
        );
      }
      const oversized = new Blob([new Uint8Array(1_100_000)]).stream();
      expect(
        yield* send(`${API}/mcp`, {
          ...toolsList,
          body: oversized,
          duplex: "half",
        } as RequestInit)
      ).toMatchObject({ status: 413 });
    })
  );

  it.effect("refuses webhook bodies over 1 MB", () =>
    Effect.gen(function* () {
      const send = yield* mounted;
      const huge = new Uint8Array(1_100_000);
      for (const path of [
        "/webhooks/in/src_huge",
        "/slack/events",
        "/ledger/webhooks/in/src_huge",
        "/ledger/webhooks/slack/events",
      ]) {
        for (const body of [huge, new Blob([huge]).stream()]) {
          expect(
            yield* send(`${API}${path}`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body,
              duplex: "half",
            } as RequestInit),
            path
          ).toMatchObject({ status: 413 });
        }
      }
    })
  );

  it.effect(
    "serves every operation at /v1 and the old /ledger/v1 for proxies and clients still on it",
    () =>
      Effect.gen(function* () {
        const send = yield* mounted;
        const paths = Object.values(LedgerApi.groups).flatMap((group) =>
          Object.values(group.endpoints).map(({ path }) => path)
        );
        expect(paths.length).toBeGreaterThan(30);
        for (const path of paths.flatMap((path) => [path, `/ledger${path}`])) {
          const response = yield* send(`${API}${path}`, search);
          expect(response, path).toMatchObject({ status: 401 });
          expect(
            response !== "workspace" && JSON.parse(response.text)._tag
          ).toBe("KeyRequired");
        }
        const legacyMcp = yield* send(`${API}/ledger/mcp`, toolsList);
        expect(legacyMcp).toMatchObject({ status: 401 });
        expect(
          legacyMcp !== "workspace" && legacyMcp.headers.get("www-authenticate")
        ).toBe(`Bearer resource_metadata="${RESOURCE_METADATA}"`);
      })
  );

  it.effect(
    "redirects old /ledger reads and takes API, MCP and webhook writes there",
    () =>
      Effect.gen(function* () {
        const send = yield* mounted;
        const moved = yield* send(`${API}/ledger/v1/openapi.json?x=1`);
        expect(moved).toMatchObject({ status: 308 });
        expect(moved !== "workspace" && moved.headers.get("location")).toBe(
          "/v1/openapi.json?x=1"
        );
        for (const path of [
          "/ledger/healthz/deep",
          "/ledger/workspace/v1/me.get",
          "/ledger/mcp/",
        ]) {
          expect(yield* send(`${API}${path}`, search), path).toBe("workspace");
        }
        for (const path of [
          "/ledger/v1/events.search",
          "/ledger/mcp",
          "/ledger/github/events",
          "/ledger/linear/events",
          "/ledger/webhooks/slack/events",
          "/ledger/webhooks/in/src_old",
        ]) {
          expect(yield* send(`${API}${path}`, search), path).not.toBe(
            "workspace"
          );
        }
      })
  );
});
