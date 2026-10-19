import { describe, expect, test } from "bun:test";
import { Effect, TestClock, TestContext } from "effect";
import { GmailFake, GmailFakeLive } from "../src/gmail-fake";

const run = (body: Effect.Effect<void, never, GmailFake>) =>
  Effect.runPromise(
    body.pipe(
      Effect.provide(GmailFakeLive),
      Effect.provide(TestContext.TestContext)
    )
  );

const call = (url: string, init?: RequestInit) =>
  Effect.promise(async () => {
    const response = await fetch(url, init);
    return { status: response.status, body: await response.json() };
  });

const accessToken = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const { body } = yield* call(fake.tokenUrl, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code: "c" }),
  });
  return { authorization: `Bearer ${body.access_token}` };
});

describe("GmailFake", () => {
  test("consent sends the browser back to the app with a code and its state", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const response = yield* Effect.promise(() =>
          fetch(
            `${fake.baseUrl}/o/oauth2/v2/auth?redirect_uri=${encodeURIComponent("http://127.0.0.1:3065/api/auth/oauth2/callback/gmail")}&state=s1`,
            { redirect: "manual" }
          )
        );
        expect([response.status, response.headers.get("location")]).toEqual([
          302,
          "http://127.0.0.1:3065/api/auth/oauth2/callback/gmail?code=fake-consent&state=s1",
        ]);
      })
    ));

  test("history lists a delivered message until history expires", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const headers = yield* accessToken;
        const history = `${fake.baseUrl}/gmail/v1/users/me/history?startHistoryId=1000`;

        yield* fake.deliver({
          from: "ada@example.com",
          subject: "Quarterly numbers",
          text: "See attached.",
        });
        const listed = yield* call(history, { headers });

        expect(listed).toEqual({
          status: 200,
          body: {
            historyId: "1001",
            history: [
              {
                id: "1001",
                messages: [{ id: "1800000001", threadId: "1800000001" }],
                messagesAdded: [
                  {
                    message: {
                      id: "1800000001",
                      threadId: "1800000001",
                      labelIds: ["INBOX", "UNREAD"],
                    },
                  },
                ],
              },
            ],
          },
        });

        yield* fake.expireHistory();
        const expired = yield* call(history, { headers });

        expect(expired.status).toBe(404);
      })
    ));

  test("rate limits one call and rejects revoked tokens", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const headers = yield* accessToken;
        const profile = `${fake.baseUrl}/gmail/v1/users/me/profile`;

        yield* fake.rateLimit("30 seconds");
        const limited = yield* call(profile, { headers });
        const stillLimited = yield* call(profile, { headers });
        yield* TestClock.adjust("30 seconds");
        const recovered = yield* call(profile, { headers });
        yield* fake.revokeToken();
        const revoked = yield* call(profile, { headers });
        const refresh = yield* call(fake.tokenUrl, {
          method: "POST",
          body: new URLSearchParams({ grant_type: "refresh_token" }),
        });

        expect(limited.status).toBe(429);
        expect(limited.body.error.message).toBe(
          "User-rate limit exceeded.  Retry after 1970-01-01T00:00:30.000Z"
        );
        expect(stillLimited.status).toBe(429);
        expect(recovered.body.emailAddress).toBe("owner@example.com");
        expect(revoked.status).toBe(401);
        expect(refresh.body.error).toBe("invalid_grant");
      })
    ));
});
