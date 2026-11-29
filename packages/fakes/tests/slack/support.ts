import { Effect, TestContext } from "effect";
import { SlackFake, SlackFakeLive } from "../../src/slack/slack-fake";

export const run = (body: Effect.Effect<void, never, SlackFake>) =>
  Effect.runPromise(
    body.pipe(
      Effect.provide(SlackFakeLive),
      Effect.provide(TestContext.TestContext)
    )
  );

export const CALLBACK = "http://127.0.0.1:3015/api/auth/oauth2/callback/slack";

export const call = (
  method: string,
  params: Record<string, string>,
  token?: string
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    return yield* Effect.promise(async () => {
      const response = await fetch(`${fake.apiUrl}/${method}`, {
        method: "POST",
        headers:
          token === undefined ? {} : { authorization: `Bearer ${token}` },
        body: new URLSearchParams(params),
      });
      const scopes = response.headers.get("x-oauth-scopes");
      const text = await response.text();
      return {
        status: response.status,
        retryAfter: response.headers.get("retry-after"),
        ...(scopes === null ? {} : { scopes }),
        body: text.startsWith("{") ? JSON.parse(text) : { raw: text },
      };
    });
  });

export const consent = (query: Record<string, string>) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const url = `${fake.authorizeUrl}?${new URLSearchParams(query)}`;
    return yield* Effect.promise(async () => {
      const response = await fetch(url, { redirect: "manual" });
      return [response.status, response.headers.get("location")];
    });
  });

export const aliceToken = Effect.flatMap(SlackFake, (fake) =>
  fake.grantToken("U0ALICE", ["channels:history"])
);

export const textsOf = (messages: readonly { ts: string; text: string }[]) =>
  messages.map(({ ts, text }) => [ts, text]);
