import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Option } from "effect";
import { githubAppConfig } from "../src/github-app";
import { ledgerGithubOAuthConfig } from "../src/github-ledger-oauth";

const fromConfig = (values: Record<string, string>) =>
  Effect.runPromise(
    Effect.withConfigProvider(
      ledgerGithubOAuthConfig,
      ConfigProvider.fromMap(new Map(Object.entries(values)))
    )
  );

test("Workspace GitHub credentials never enable Ledger authorization", async () => {
  const config = await fromConfig({
    GITHUB_CLIENT_ID: "workspace-client",
    GITHUB_CLIENT_SECRET: "workspace-secret",
    GITHUB_APP_CLIENT_ID: "workspace-connect-client",
    GITHUB_APP_CLIENT_SECRET: "workspace-connect-secret",
  });
  expect(Option.isNone(config)).toBe(true);
});

test.each([
  "LEDGER_SITE_ORIGIN",
  "LEDGER_GITHUB_WEB_ORIGIN",
])("invalid %s disables Ledger OAuth without failing its config load", async (key) => {
  const config = await fromConfig({
    LEDGER_GITHUB_CLIENT_ID: "ledger-client",
    LEDGER_GITHUB_CLIENT_SECRET: "ledger-secret",
    [key]: "https://example.com",
  });
  expect(Option.isNone(config)).toBe(true);
});

test.each([
  ["GITHUB_APP_ID", "invalid"],
  ["GITHUB_API_ORIGIN", "https://example.com"],
])("invalid %s disables shared app config without failing startup", async (key, value) => {
  const readApp = (overrides: Record<string, string>) =>
    Effect.runPromise(
      Effect.withConfigProvider(
        githubAppConfig,
        ConfigProvider.fromMap(
          new Map(
            Object.entries({
              GITHUB_APP_ID: "42",
              GITHUB_APP_SLUG: "fixture",
              GITHUB_APP_PRIVATE_KEY: "fixture-private-key",
              ...overrides,
            })
          )
        )
      )
    );
  expect(Option.getOrThrow(await readApp({})).apiOrigin).toBe(
    "https://api.github.com"
  );
  expect(Option.isNone(await readApp({ [key]: value }))).toBe(true);
});
