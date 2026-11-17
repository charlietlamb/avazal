import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer } from "effect";
import {
  PushVerifier,
  PushVerifierLive,
} from "../../src/adapters/push-verifier";

const verifierFrom = (env: ReadonlyMap<string, string>) =>
  Effect.runPromise(
    PushVerifier.pipe(
      Effect.provide(
        PushVerifierLive.pipe(
          Layer.provide(
            Layer.setConfigProvider(ConfigProvider.fromMap(new Map(env)))
          )
        )
      )
    )
  );

const ENV = new Map([
  ["GMAIL_PUSH_AUDIENCE", "https://api.example.com/webhooks/gmail"],
  ["GMAIL_PUSH_SERVICE_ACCOUNT", "push@example.iam.gserviceaccount.com"],
]);

test("Gmail push identity must be configured without production fallbacks", async () => {
  for (const key of ENV.keys()) {
    const env = new Map(ENV);
    env.delete(key);
    await expect(verifierFrom(env)).rejects.toThrow(key);
    env.set(key, "");
    await expect(verifierFrom(env)).rejects.toThrow(key);
  }
});

test("configured Gmail push verifier still rejects missing authorization", async () => {
  const verifier = await verifierFrom(ENV);
  await expect(Effect.runPromise(verifier.verify(undefined))).rejects.toThrow();
});
