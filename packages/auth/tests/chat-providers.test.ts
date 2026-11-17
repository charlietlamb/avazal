import { expect, test } from "bun:test";
import { ConfigProvider, Effect, Layer } from "effect";
import { AuthConfig, AuthConfigLive } from "../src/config";
import { connectableChatProviders } from "../src/connections/chat-providers";

const connectableFrom = (env: ReadonlyMap<string, string>) =>
  Effect.runPromise(
    Effect.map(AuthConfig, connectableChatProviders).pipe(
      Effect.provide(
        AuthConfigLive.pipe(
          Layer.provide(Layer.setConfigProvider(ConfigProvider.fromMap(env)))
        )
      )
    )
  );

const SECRET: ReadonlyMap<string, string> = new Map([
  ["BETTER_AUTH_SECRET", "chat-providers-test-secret-chat-providers"],
  ["BETTER_AUTH_URL", "http://localhost:3005"],
  ["AUTH_TRUSTED_ORIGINS", "http://localhost:3005,http://localhost:3007"],
]);

const withSlack = (clientId: string, clientSecret: string) =>
  new Map(SECRET)
    .set("SLACK_CLIENT_ID", clientId)
    .set("SLACK_CLIENT_SECRET", clientSecret);

test("Slack is connectable only when its OAuth app is configured", async () => {
  expect(await connectableFrom(withSlack("A0CLIENT", "shh"))).toEqual([
    "slack",
  ]);
  expect(await connectableFrom(SECRET)).toEqual([]);
});

test("blank Slack credentials leave nothing connectable", async () => {
  expect(await connectableFrom(withSlack(" ", "shh"))).toEqual([]);
  expect(await connectableFrom(withSlack("A0CLIENT", " "))).toEqual([]);
});
