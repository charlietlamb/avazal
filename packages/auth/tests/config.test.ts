import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer, Redacted } from "effect";
import { AuthConfig, AuthConfigLive } from "../src/config";

const authConfigFrom = (env: ReadonlyMap<string, string>) =>
  Effect.runPromise(
    AuthConfig.pipe(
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
  expect((await authConfigFrom(SECRET)).trustedOrigins).toEqual([
    "http://localhost:3005",
    "http://localhost:3007",
  ]);
});

test("AUTH_TRUSTED_ORIGINS replaces the local defaults", async () => {
  const env = new Map(SECRET).set(
    "AUTH_TRUSTED_ORIGINS",
    "https://avazal.com, https://app.avazal.com"
  );
  expect((await authConfigFrom(env)).trustedOrigins).toEqual([
    "https://avazal.com",
    "https://app.avazal.com",
  ]);
});

const LEGACY_GOOGLE = [
  ["GOOGLE_CLIENT_ID", "integration-client"],
  ["GOOGLE_CLIENT_SECRET", "integration-secret"],
] as const;

const DEDICATED_GOOGLE = [
  ["GOOGLE_SIGN_IN_CLIENT_ID", "identity-client"],
  ["GOOGLE_SIGN_IN_CLIENT_SECRET", "identity-secret"],
] as const;

test("Google sign-in uses its dedicated pair while Gmail keeps the existing credentials", async () => {
  const { google, gmail } = await authConfigFrom(
    new Map([
      ...SECRET,
      ...LEGACY_GOOGLE,
      ...DEDICATED_GOOGLE,
      ["GOOGLE_REDIRECT_URI", "https://example.test/api/auth/callback/google"],
      ["GMAIL_TOKEN_URL", "http://localhost:3008/token"],
    ])
  );

  expect(google).toEqual({
    clientId: "identity-client",
    clientSecret: Redacted.make("identity-secret"),
    redirectUri: "https://example.test/api/auth/callback/google",
  });
  expect(gmail).toMatchObject({
    clientId: "integration-client",
    clientSecret: Redacted.make("integration-secret"),
    tokenUrl: "http://localhost:3008/token",
  });
});

test("Google sign-in works without enabling Gmail", async () => {
  const { google, gmail } = await authConfigFrom(
    new Map([...SECRET, ...DEDICATED_GOOGLE])
  );

  expect(google).toMatchObject({
    clientId: "identity-client",
    clientSecret: Redacted.make("identity-secret"),
  });
  expect(gmail).toBeUndefined();
});

test("Google sign-in falls back to the legacy pair when both dedicated variables are absent", async () => {
  const { google, gmail } = await authConfigFrom(
    new Map([...SECRET, ...LEGACY_GOOGLE])
  );

  const credentials = {
    clientId: "integration-client",
    clientSecret: Redacted.make("integration-secret"),
  };
  expect(google).toMatchObject(credentials);
  expect(gmail).toMatchObject(credentials);
});

test("Google sign-in and Gmail remain disabled without credentials", async () => {
  const { google, gmail } = await authConfigFrom(SECRET);
  expect(google).toBeUndefined();
  expect(gmail).toBeUndefined();
});

test.each([
  ["missing ID", undefined, "identity-secret"],
  ["missing secret", "identity-client", undefined],
  ["blank ID", " ", "identity-secret"],
  ["blank secret", "identity-client", " "],
  ["empty pair", "", ""],
])("rejects dedicated Google sign-in configuration with %s", async (_, id, secret) => {
  const env = new Map([...SECRET, ...LEGACY_GOOGLE]);
  if (id !== undefined) {
    env.set("GOOGLE_SIGN_IN_CLIENT_ID", id);
  }
  if (secret !== undefined) {
    env.set("GOOGLE_SIGN_IN_CLIENT_SECRET", secret);
  }

  await expect(authConfigFrom(env)).rejects.toThrow(
    "GOOGLE_SIGN_IN_CLIENT_ID and GOOGLE_SIGN_IN_CLIENT_SECRET must both be unset or both be non-empty."
  );
});
