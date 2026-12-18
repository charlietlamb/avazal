import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Exit, Layer, Option } from "effect";
import { AuthConfig, AuthConfigLive } from "../src/config";
import {
  audienceDigest,
  audienceTagOf,
  tagAudience,
} from "../src/oauth/audience-tag";
import { mcpAudiences, mcpResourceFor } from "../src/oauth/mcp-audiences";

const configFrom = (entries: Record<string, string>) =>
  Effect.runPromiseExit(
    AuthConfig.pipe(
      Effect.provide(
        AuthConfigLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(
              ConfigProvider.fromMap(
                new Map(
                  Object.entries({
                    BETTER_AUTH_SECRET: "config-test-secret-config-test-secret",
                    BETTER_AUTH_URL: "https://work.avazal.com",
                    ...entries,
                  })
                )
              )
            )
          )
        )
      )
    )
  );

const loaded = async (entries: Record<string, string> = {}) => {
  const exit = await configFrom(entries);
  if (Exit.isFailure(exit)) {
    throw new Error("config failed to load");
  }
  return exit.value;
};

test("both API hosts are MCP audiences by default", async () => {
  expect(mcpAudiences(await loaded())).toEqual([
    "https://api.avazal.com/workspace/mcp",
    "https://api.work.avazal.com/workspace/mcp",
  ]);
});

test("API_ORIGIN and API_ORIGIN_ALIASES replace the defaults", async () => {
  const config = await loaded({
    API_ORIGIN: "https://api.work.avazal.com",
    API_ORIGIN_ALIASES: "",
  });
  expect(mcpAudiences(config)).toEqual([
    "https://api.work.avazal.com/workspace/mcp",
  ]);
});

test("an independent API does not inherit hosted aliases", async () => {
  const config = await loaded({
    API_ORIGIN: "https://api.self-hosted.example",
    BETTER_AUTH_URL: "https://app.self-hosted.example",
  });
  expect(mcpAudiences(config)).toEqual([
    "https://api.self-hosted.example/workspace/mcp",
  ]);
});

test("an http web origin is an audience for the loopback stack", async () => {
  const config = await loaded({
    BETTER_AUTH_URL: "http://localhost:3005",
    API_ORIGIN: "http://localhost:3005",
    API_ORIGIN_ALIASES: "",
  });
  expect(mcpAudiences(config)).toEqual(["http://localhost:3005/workspace/mcp"]);
});

test("an origin with a path is refused", async () => {
  const exit = await configFrom({ API_ORIGIN: "https://api.avazal.com/v1" });
  expect(Exit.isFailure(exit)).toBe(true);
});

test("the advertised resource follows a configured host and ignores any other", async () => {
  const config = await loaded();
  expect(mcpResourceFor(config, "https://api.work.avazal.com")).toBe(
    "https://api.work.avazal.com/workspace/mcp"
  );
  expect(mcpResourceFor(config, "https://evil.test")).toBe(
    "https://api.avazal.com/workspace/mcp"
  );
});

test("a tagged token carries the digest of its resource", () => {
  const resource = "https://api.work.avazal.com/workspace/mcp";
  expect(audienceTagOf(tagAudience("abc", resource))).toEqual(
    Option.some(audienceDigest(resource))
  );
  expect(audienceDigest(resource)).not.toBe(
    audienceDigest("https://api.avazal.com/workspace/mcp")
  );
  expect(audienceTagOf("untagged")).toEqual(Option.none());
});
