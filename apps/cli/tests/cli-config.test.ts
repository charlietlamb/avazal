import { describe, expect, test } from "bun:test";
import { WORK_API_ORIGIN } from "@avazal/schema/public/endpoints";
import { ConfigProvider, Effect, Redacted } from "effect";
import { CliConfig } from "../src/cli-config";

const read = (env: Record<string, string>) =>
  Effect.runPromise(
    CliConfig.pipe(
      Effect.withConfigProvider(
        ConfigProvider.fromMap(new Map(Object.entries(env)))
      )
    )
  );

describe("CliConfig", () => {
  test("defaults to the work API host", async () => {
    const config = await read({ AVAZAL_API_KEY: "avz_k" });
    expect(config.url).toBe(WORK_API_ORIGIN);
    expect(Redacted.value(config.key)).toBe("avz_k");
  });

  test("AVAZAL_URL overrides the default", async () => {
    const config = await read({
      AVAZAL_API_KEY: "avz_k",
      AVAZAL_URL: "https://api.avazal.com",
    });
    expect(config.url).toBe("https://api.avazal.com");
  });
});
