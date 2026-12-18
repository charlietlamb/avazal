import { WORKSPACE_PATH } from "@avazal/schema/public/endpoints";
import { WORKSPACE_MCP_SERVER_CARD_PATH } from "../src/lib/site/public-site";
import { LEDGER_PATH } from "../src/oauth/ledger-auth-path";

export const API_PREFIXES = ["/v1", "/api", WORKSPACE_PATH];

export const apiRewrites = (apiOrigin: string) =>
  API_PREFIXES.map((prefix) => {
    const path =
      prefix === WORKSPACE_PATH
        ? `(?!${WORKSPACE_MCP_SERVER_CARD_PATH}$)${prefix}/(.+)`
        : `(?!${LEDGER_PATH}/)${prefix}(?:/(.*))?`;
    return { src: `^${path}$`, dest: `${new URL(prefix, apiOrigin).href}/$1` };
  });
