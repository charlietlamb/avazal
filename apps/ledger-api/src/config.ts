import { accountsConfigLayer } from "@avazal/accounts/accounts-config";
import { Config, ConfigProvider, Context, Effect, Layer } from "effect";

export const SITE_ORIGIN = "https://www.avazal.com";
const API_ORIGIN = "https://ledger.avazal.com";

export const AUTH_PATH = "/api/ledger/auth";
export const MCP_PATH = "/mcp";
export const AUTH_SERVER_METADATA_PATH = `/.well-known/oauth-authorization-server${AUTH_PATH}`;
export const PROTECTED_RESOURCE_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`;

const SHARED_KEYS: ReadonlySet<string> = new Set([
  "BETTER_AUTH_SECRET",
  "BUILD_REVISION",
  "DATA_KMS_KEY_ID",
  "NODE_ENV",
  "TYPESAFE_API_KEY",
]);

const ledgerKey = (name: string) =>
  SHARED_KEYS.has(name) || name.startsWith("AWS_") || name.startsWith("LEDGER_")
    ? name
    : `LEDGER_${name}`;

export const withLedgerConfig = <A, E, R>(layer: Layer.Layer<A, E, R>) =>
  Layer.fresh(layer).pipe(
    Layer.locallyEffect((build) =>
      Effect.configProviderWith((provider) =>
        Effect.withConfigProvider(
          build,
          ConfigProvider.mapInputPath(provider, ledgerKey)
        )
      )
    )
  );

export interface LedgerApiConfigShape {
  readonly apiOrigin: string;
  readonly resource: string;
}

export class LedgerApiConfig extends Context.Tag(
  "@avazal/ledger-api/LedgerApiConfig"
)<LedgerApiConfig, LedgerApiConfigShape>() {}

const ledgerApiConfig = Config.url("API_ORIGIN").pipe(
  Config.withDefault(new URL(API_ORIGIN)),
  Config.map(
    ({ origin }): LedgerApiConfigShape => ({
      apiOrigin: origin,
      resource: `${origin}${MCP_PATH}`,
    })
  )
);

export const LedgerApiConfigLive = Layer.effect(
  LedgerApiConfig,
  ledgerApiConfig
);

export const LedgerAccountsConfigLive = accountsConfigLayer({
  url: SITE_ORIGIN,
  trustedOrigins: [SITE_ORIGIN],
});
