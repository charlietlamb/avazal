import { cryptoWithProvider } from "@avazal/crypto/layers";
import { operationName } from "@avazal/ledger/api/catalog";
import { HttpServerRequest } from "@effect/platform";
import { ConfigProvider, Effect, Layer } from "effect";
import { runEveProcess } from "../../src/agent/eve-process";
import { ledgerMcpLayer } from "../../src/agent/ledger-mcp";
import {
  HARNESS_CONFIG,
  SPIN_TOOL,
  TEST_LEDGER_DATABASE_URL,
  TestMemoryKeyProvider,
} from "./harness-config";

const spinning = process.env[SPIN_TOOL];

const config = new Map([
  ...HARNESS_CONFIG,
  ["DATABASE_URL", process.env[TEST_LEDGER_DATABASE_URL] ?? ""],
  ["DATABASE_POOL_MAX", "5"],
]);

const spin = () => {
  for (;;) {
    Math.random();
  }
};

await runEveProcess(
  ledgerMcpLayer(cryptoWithProvider(TestMemoryKeyProvider), (api) =>
    spinning === undefined
      ? api
      : Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
          operationName(request.url.split("?")[0] ?? "") === spinning
            ? Effect.sync(spin)
            : api
        )
  ).pipe(
    Layer.provide(
      Layer.setConfigProvider(
        ConfigProvider.fromMap(
          new Map(
            [...config].flatMap(([key, value]) => [
              [key, value],
              [`LEDGER_${key}`, value],
            ])
          )
        )
      )
    )
  )
);
