import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ConfigProvider, Effect, Layer } from "effect";
import { makeLocalApp } from "../src/local-app";
import { LocalViewerLive } from "../src/local-config";
import { orgId, store } from "./contract-cases";

const PORT = 3107;
export const ORIGIN = `http://127.0.0.1:${PORT}`;
const services = Layer.merge(store, LocalViewerLive).pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(new Map([["LEDGER_ORG_ID", orgId]]))
    )
  )
);
const withApp = makeLocalApp(PORT, services);
export const rpc = (operation: string, input: unknown) =>
  new Request(`${ORIGIN}/v1/${operation}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

type Fetch = (request: Request) => Promise<Response>;

export const withLedger = (
  run: (fetch: Fetch, client: Client) => Promise<void>
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fetch = yield* withApp;
        const client = yield* Effect.acquireRelease(
          Effect.sync(
            () => new Client({ name: "ledger-contract-test", version: "0.0.0" })
          ),
          (client) => Effect.promise(() => client.close())
        );
        yield* Effect.promise(async () => {
          await client.connect(
            new StreamableHTTPClientTransport(new URL("/mcp", ORIGIN), {
              fetch: (url, init) => fetch(new Request(url, init)),
            })
          );
          await run(fetch, client);
        });
      })
    )
  );
