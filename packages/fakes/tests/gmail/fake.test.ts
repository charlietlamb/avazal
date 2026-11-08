import { describe, expect, test } from "bun:test";
import { Effect, TestClock, TestContext } from "effect";
import { GmailFake, GmailFakeLive } from "../../src/gmail/gmail-fake";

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
          "http://127.0.0.1:3065/api/auth/oauth2/callback/gmail?state=s1&code=consent-1",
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

  test("sends raw MIME and finds it again by rfc822msgid", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const headers = yield* accessToken;
        const api = `${fake.baseUrl}/gmail/v1/users/me`;
        const raw = [
          "From: Olive <owner@example.com>",
          "To: =?UTF-8?B?Sm9zw6k=?= <jose@example.com>, Ann Lee",
          " <ann@example.com>",
          "Bcc: audit@example.com",
          "Subject: =?UTF-8?B?Q2Fmw6k=?= =?UTF-8?Q?_plans?=",
          "Message-ID: <mmid_1@example.com>",
          "In-Reply-To: <m1@example.com>",
          "MIME-Version: 1.0",
          'Content-Type: multipart/alternative; boundary="=_b"',
          "",
          "--=_b",
          "Content-Type: text/plain; charset=UTF-8",
          "Content-Transfer-Encoding: quoted-printable",
          "",
          "na=C3=AFve and a soft=",
          " break",
          "--=_b",
          "Content-Type: text/html; charset=UTF-8",
          "Content-Transfer-Encoding: 7bit",
          "",
          "<p>Hi</p>",
          "--=_b--",
        ].join("\r\n");

        const sent = yield* call(`${api}/messages/send`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            raw: Buffer.from(raw).toString("base64url"),
          }),
        });
        const found = yield* call(
          `${api}/messages?q=${encodeURIComponent("rfc822msgid:<mmid_1@example.com>")}`,
          { headers }
        );
        const unknown = yield* call(
          `${api}/messages?q=${encodeURIComponent("rfc822msgid:<mmid_2@example.com>")}`,
          { headers }
        );
        const [stored] = yield* fake.sent();

        expect(found.body.messages).toEqual([
          { id: sent.body.id, threadId: sent.body.threadId },
        ]);
        expect(unknown.body.messages).toEqual([]);
        expect({
          to: stored?.to,
          bcc: stored?.bcc,
          subject: stored?.subject,
          messageId: stored?.messageId,
          headers: stored?.headers,
          text: stored?.text,
          html: stored?.html,
          raw: stored?.raw,
        }).toEqual({
          to: "José <jose@example.com>, Ann Lee <ann@example.com>",
          bcc: "audit@example.com",
          subject: "Café plans",
          messageId: "<mmid_1@example.com>",
          headers: { "In-Reply-To": "<m1@example.com>" },
          text: "naïve and a soft break",
          html: "<p>Hi</p>",
          raw,
        });
        expect(
          (yield* fake.requests())
            .filter(({ path }) => path.endsWith("/messages"))
            .map(({ query }) => decodeURIComponent(query))
        ).toEqual([
          "?q=rfc822msgid:<mmid_1@example.com>",
          "?q=rfc822msgid:<mmid_2@example.com>",
        ]);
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

  test("a new consent after a revoke issues a working grant and the old token stays revoked", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const profile = `${fake.baseUrl}/gmail/v1/users/me/profile`;
        const before = yield* accessToken;
        yield* fake.revokeToken();
        const after = yield* accessToken;

        expect((yield* call(profile, { headers: before })).status).toBe(401);
        expect(
          (yield* call(profile, { headers: after })).body.emailAddress
        ).toBe("owner@example.com");
      })
    ));
  test("an injected send failure also fails the multipart upload send", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const headers = yield* accessToken;
        const boundary = "fake_upload";
        const body = [
          `--${boundary}`,
          "Content-Type: application/json; charset=UTF-8",
          "",
          "{}",
          `--${boundary}`,
          "Content-Type: message/rfc822",
          "",
          "From: owner@example.com\r\nTo: ada@example.com\r\nSubject: Hi\r\n\r\nHello",
          `--${boundary}--`,
        ].join("\r\n");
        const upload = () =>
          call(
            `${fake.baseUrl}/upload/gmail/v1/users/me/messages/send?uploadType=multipart`,
            {
              method: "POST",
              headers: {
                ...headers,
                "content-type": `multipart/related; boundary=${boundary}`,
              },
              body,
            }
          );

        yield* fake.failNext("/messages/send", 503);
        const failed = yield* upload();
        const sent = yield* upload();

        expect([failed.status, failed.body.error.status]).toEqual([
          503,
          "UNAVAILABLE",
        ]);
        expect(sent.status).toBe(200);
        expect((yield* fake.sent()).length).toBe(1);
      })
    ));
  test("a malformed JSON body gets Google's 400 instead of a crash", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const headers = yield* accessToken;
        const response = yield* call(
          `${fake.baseUrl}/gmail/v1/users/me/messages/send`,
          { method: "POST", headers, body: "{not json" }
        );

        expect([response.status, response.body.error.status]).toEqual([
          400,
          "INVALID_ARGUMENT",
        ]);
        expect(yield* fake.sent()).toEqual([]);
      })
    ));
});
