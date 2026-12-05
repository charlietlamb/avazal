import { accountsConfigLayer } from "@avazal/accounts/accounts-config";
import { Config, Context, Layer } from "effect";

const SITE_ORIGIN = "https://www.avazal.com";
const API_ORIGIN = "https://ledger.avazal.com";
const DEFAULT_PORT = 3200;

export const AUTH_PATH = "/api/ledger/auth";
export const MCP_PATH = "/mcp";
export const AUTH_SERVER_METADATA_PATH = `/.well-known/oauth-authorization-server${AUTH_PATH}`;
export const PROTECTED_RESOURCE_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`;

export interface LedgerApiConfigShape {
  readonly apiOrigin: string;
  readonly host: string;
  readonly port: number;
  readonly resource: string;
}

export class LedgerApiConfig extends Context.Tag(
  "@avazal/ledger-api/LedgerApiConfig"
)<LedgerApiConfig, LedgerApiConfigShape>() {}

const ledgerApiConfig = Config.all({
  apiOrigin: Config.url("API_ORIGIN").pipe(
    Config.withDefault(new URL(API_ORIGIN)),
    Config.map((url) => url.origin)
  ),
  host: Config.string("HOST").pipe(Config.withDefault("0.0.0.0")),
  port: Config.port("PORT").pipe(Config.withDefault(DEFAULT_PORT)),
}).pipe(
  Config.map(
    ({ apiOrigin, host, port }): LedgerApiConfigShape => ({
      apiOrigin,
      host,
      port,
      resource: `${apiOrigin}${MCP_PATH}`,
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
