import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer } from "effect";
import { AuthConfig, AuthConfigLive } from "../src/config";

const configFrom = (env: ReadonlyMap<string, string>) =>
  Effect.runPromise(
    AuthConfig.pipe(
      Effect.provide(
        AuthConfigLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map(env)))
          )
        )
      )
    )
  );

const ENV = new Map([
  ["BETTER_AUTH_SECRET", "config-test-secret-config-test-secret"],
  ["BETTER_AUTH_URL", "https://app.avazal.com"],
  ["AUTH_TRUSTED_ORIGINS", "https://avazal.com, https://app.avazal.com"],
]);

test("configured auth values have no implicit local origins", async () => {
  const config = await configFrom(ENV);
  expect(config.url).toBe("https://app.avazal.com");
  expect(config.trustedOrigins).toEqual([
    "https://avazal.com",
    "https://app.avazal.com",
  ]);
});

test("missing or blank auth settings fail in every environment", async () => {
  for (const environment of ["development", "test", "production"]) {
    for (const key of ["BETTER_AUTH_URL", "AUTH_TRUSTED_ORIGINS"]) {
      const env = new Map(ENV).set("NODE_ENV", environment);
      env.delete(key);
      await expect(configFrom(env)).rejects.toThrow(key);
      env.set(key, "  ");
      await expect(configFrom(env)).rejects.toThrow(key);
    }
  }
  await expect(
    configFrom(new Map(ENV).set("AUTH_TRUSTED_ORIGINS", " , , "))
  ).rejects.toThrow("AUTH_TRUSTED_ORIGINS");
});

test("explicit local origins support web and desktop development", async () => {
  const config = await configFrom(
    new Map(ENV)
      .set("BETTER_AUTH_URL", "http://localhost:3005")
      .set(
        "AUTH_TRUSTED_ORIGINS",
        "http://localhost:3005,http://localhost:3007"
      )
  );
  expect(config.url).toBe("http://localhost:3005");
  expect(config.trustedOrigins).toEqual([
    "http://localhost:3005",
    "http://localhost:3007",
  ]);
});
