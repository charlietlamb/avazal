import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Either } from "effect";
import {
  hasAllowedAudience,
  hashToken,
  requiredResource,
} from "../src/oauth/opaque-token";
import { audiencesOf, publicOrigins } from "../src/oauth/resource-config";

const current = "https://api.work.avazal.com/mcp";
const previous = "https://api.avazal.com/mcp";
const config = (values: Record<string, string>) =>
  publicOrigins.pipe(
    Effect.withConfigProvider(
      ConfigProvider.fromMap(new Map(Object.entries(values)))
    )
  );

test("the configured primary and migration aliases determine the MCP audiences", async () => {
  const origins = await Effect.runPromise(
    config({
      API_ORIGIN: "https://api.work.avazal.com",
      MCP_RESOURCE_ALIASES: "https://api.avazal.com, https://www.avazal.com",
      SITE_ORIGIN: "https://www.avazal.com",
      DOCS_ORIGIN: "https://docs.avazal.com",
      MCP_ALLOW_LEGACY_TOKENS: "false",
    })
  );
  expect(audiencesOf(origins, origins.site)).toEqual([
    current,
    previous,
    "https://www.avazal.com/mcp",
  ]);
  expect(origins.allowLegacyTokens).toBe(false);
  expect(audiencesOf(origins, "http://localhost:3015")).toContain(
    "http://localhost:3015/mcp"
  );
});

test("resource config rejects paths and the token request must select exactly one configured resource", async () => {
  expect(
    Either.isLeft(
      await Effect.runPromise(
        Effect.either(
          config({
            API_ORIGIN: current,
          })
        )
      )
    )
  ).toBe(true);
  expect(requiredResource(current, [current, previous])).toBe(current);
  for (const resource of [
    undefined,
    "",
    "https://ledger.example/mcp",
    [current, previous],
  ]) {
    expect(() => requiredResource(resource, [current, previous])).toThrow();
  }
});

test("stored opaque tokens are admitted only for configured audiences or explicit legacy compatibility", () => {
  const nonce = "a".repeat(43);
  const marked = (resource: string) => `r1.${hashToken(resource)}.${nonce}`;
  expect(hasAllowedAudience(marked(current), [current, previous], false)).toBe(
    true
  );
  expect(hasAllowedAudience(marked(previous), [current, previous], false)).toBe(
    true
  );
  expect(hasAllowedAudience(marked(previous), [current], true)).toBe(false);
  expect(
    hasAllowedAudience(
      marked("https://ledger.example/mcp"),
      [current, previous],
      true
    )
  ).toBe(false);
  expect(hasAllowedAudience(`${marked(current)}.extra`, [current], true)).toBe(
    false
  );
  expect(hasAllowedAudience("a".repeat(32), [current], true)).toBe(true);
  expect(hasAllowedAudience("a".repeat(32), [current], false)).toBe(false);
});
