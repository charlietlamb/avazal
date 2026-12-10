import { LEDGER_PATH } from "../src/oauth/ledger-auth-path";

export const API_PREFIXES = ["/v1", "/api", "/workspace"];

export const apiRewrites = (apiOrigin: string) =>
  API_PREFIXES.map((prefix) => ({
    src: `^(?!${LEDGER_PATH}/)${prefix}${prefix === "/workspace" ? "/(.+)" : "(?:/(.*))?"}$`,
    dest: `${new URL(prefix, apiOrigin).href}/$1`,
  }));
