import { expect, test } from "bun:test";
import {
  API_PATH,
  LEDGER_MCP_URL,
  LEDGER_REST_URL,
} from "@avazal/ledger/api/endpoints";
import { Config, ConfigProvider, Context, Effect, Layer } from "effect";
import {
  LedgerApiConfig,
  LedgerApiConfigLive,
  withLedgerConfig,
} from "../src/config";

class Database extends Context.Tag("test/Database")<Database, string>() {}
class KmsKey extends Context.Tag("test/KmsKey")<KmsKey, string>() {}
class Ledger extends Context.Tag("test/Ledger")<
  Ledger,
  { readonly database: string; readonly key: string }
>() {}
class Workspace extends Context.Tag("test/Workspace")<
  Workspace,
  { readonly database: string; readonly config: string }
>() {}

const DatabaseLive = Layer.effect(Database, Config.string("DATABASE_URL"));
const KmsKeyLive = Layer.effect(KmsKey, Config.string("DATA_KMS_KEY_ID"));

const LedgerLive = withLedgerConfig(
  Layer.effect(Ledger, Effect.all({ database: Database, key: KmsKey })).pipe(
    Layer.provide(Layer.merge(DatabaseLive, KmsKeyLive))
  )
);

const WorkspaceLive = Layer.effect(
  Workspace,
  Effect.gen(function* () {
    yield* Ledger;
    return {
      database: yield* Database,
      config: yield* Config.string("DATABASE_URL"),
    };
  })
).pipe(Layer.provide(Layer.merge(LedgerLive, DatabaseLive)));

test("the ledger reads LEDGER_ keys without changing what the workspace reads", async () => {
  const result = await Effect.runPromise(
    Effect.all({ ledger: Ledger, workspace: Workspace }).pipe(
      Effect.provide(Layer.merge(WorkspaceLive, LedgerLive)),
      Effect.withConfigProvider(
        ConfigProvider.fromMap(
          new Map([
            ["DATABASE_URL", "workspace"],
            ["LEDGER_DATABASE_URL", "ledger"],
            ["DATA_KMS_KEY_ID", "shared-key"],
          ])
        )
      )
    )
  );
  expect(result).toEqual({
    ledger: { database: "ledger", key: "shared-key" },
    workspace: { database: "workspace", config: "workspace" },
  });
});

class JudgeKey extends Context.Tag("test/JudgeKey")<JudgeKey, string>() {}

test("the ledger judge reads the shared Jev key", async () => {
  const key = await Effect.runPromise(
    JudgeKey.pipe(
      Effect.provide(
        withLedgerConfig(
          Layer.effect(JudgeKey, Config.string("TYPESAFE_API_KEY"))
        )
      ),
      Effect.withConfigProvider(
        ConfigProvider.fromMap(new Map([["TYPESAFE_API_KEY", "jev"]]))
      )
    )
  );
  expect(key).toBe("jev");
});

test("the default MCP resource and API base are the published endpoints", async () => {
  const config = await Effect.runPromise(
    LedgerApiConfig.pipe(
      Effect.provide(LedgerApiConfigLive),
      Effect.withConfigProvider(ConfigProvider.fromMap(new Map()))
    )
  );
  expect(config.resource).toBe(LEDGER_MCP_URL);
  expect(`${config.apiUrl}${API_PATH}`).toBe(LEDGER_REST_URL);
});
