import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer } from "effect";
import { AuthConfig, AuthConfigLive } from "../src/config";

const trustedOriginsFrom = (env: ReadonlyMap<string, string>) =>
  Effect.runPromise(
    Effect.map(AuthConfig, (config) => config.trustedOrigins).pipe(
      Effect.provide(
        AuthConfigLive.pipe(
          Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(env)))
        )
      )
    )
  );

const SECRET: ReadonlyMap<string, string> = new Map([
  ["BETTER_AUTH_SECRET", "config-test-secret-config-test-secret"],
]);

test("without AUTH_TRUSTED_ORIGINS the web app and desktop renderer are trusted", async () => {
  expect(await trustedOriginsFrom(SECRET)).toEqual([
    "http://localhost:3005",
    "http://localhost:3007",
  ]);
});

test("AUTH_TRUSTED_ORIGINS replaces the local defaults", async () => {
  const env = new Map(SECRET).set(
    "AUTH_TRUSTED_ORIGINS",
    "https://avazal.com, https://app.avazal.com"
  );
  expect(await trustedOriginsFrom(env)).toEqual([
    "https://avazal.com",
    "https://app.avazal.com",
  ]);
});
