import { accountsConfigLayer } from "@avazal/accounts/accounts-config";
import { LEDGER_API_URL } from "@avazal/ledger/api/endpoints";
import { Config, ConfigProvider, Context, Effect, Layer } from "effect";

export const SITE_ORIGIN = "https://www.avazal.com";
const LEGACY_HOST = "ledger.avazal.com";
const WELL_KNOWN_RESOURCE = "/.well-known/oauth-protected-resource";

export const AUTH_PATH = "/api/ledger/auth";
export const MCP_PATH = "/mcp";
export const AUTH_SERVER_METADATA_PATH = `/.well-known/oauth-authorization-server${AUTH_PATH}`;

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
  readonly apiUrl: string;
  readonly legacyHost: string;
  readonly mount: `/${string}`;
  readonly resource: string;
  readonly resourceMetadata: string;
  readonly resourceMetadataPath: `/${string}`;
}

export class LedgerApiConfig extends Context.Tag(
  "@avazal/ledger-api/LedgerApiConfig"
)<LedgerApiConfig, LedgerApiConfigShape>() {}

const EDGE_SLASHES = /^\/+|\/+$/g;

const mountOf = (url: URL): `/${string}` =>
  `/${url.pathname.replace(EDGE_SLASHES, "")}`;

const ledgerApiConfig = Config.all({
  url: Config.url("API_URL").pipe(
    Config.withDefault(new URL(LEDGER_API_URL)),
    Config.validate({
      message:
        "LEDGER_API_URL needs a path, like https://api.avazal.com/ledger",
      validation: (url) => mountOf(url) !== "/",
    })
  ),
  legacyHost: Config.string("LEGACY_HOST").pipe(
    Config.withDefault(LEGACY_HOST)
  ),
}).pipe(
  Config.map(({ url, legacyHost }): LedgerApiConfigShape => {
    const mount = mountOf(url);
    const apiUrl = `${url.origin}${mount}`;
    const resourceMetadataPath =
      `${WELL_KNOWN_RESOURCE}${mount}${MCP_PATH}` as const;
    return {
      apiUrl,
      legacyHost,
      mount,
      resource: `${apiUrl}${MCP_PATH}`,
      resourceMetadata: `${url.origin}${resourceMetadataPath}`,
      resourceMetadataPath,
    };
  })
);

export const LedgerApiConfigLive = Layer.effect(
  LedgerApiConfig,
  ledgerApiConfig
);

export const LedgerAccountsConfigLive = accountsConfigLayer({
  url: SITE_ORIGIN,
  trustedOrigins: [SITE_ORIGIN],
});
