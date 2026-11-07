import { describe, expect, test } from "bun:test";
import { GmailFake, GmailFakeLive } from "@avazal/fakes/gmail/gmail-fake";
import {
  HistoryList,
  Message,
  MessageList,
  Profile,
  SendAsList,
  Sent,
  WatchResponse,
} from "@avazal/gmail/transport/wire";
import { Effect, Either, Schema } from "effect";

interface Call {
  readonly body?: unknown;
  readonly path: string;
  readonly schema: Schema.Schema.Any;
}

const RAW = Buffer.from(
  [
    "From: owner@example.com",
    "To: ada@example.com",
    "Subject: Fake schema check",
    "",
    "Hello",
  ].join("\r\n")
).toString("base64url");

const failures = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const granted = yield* Effect.promise(async () => {
    const response = await fetch(fake.tokenUrl, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "c",
      }),
    });
    return (await response.json()) as { readonly access_token: string };
  });
  const delivered = yield* fake.deliver({
    from: "Ada <ada@example.com>",
    subject: "Quarterly numbers",
    text: "See attached.",
    html: "<p>See attached.</p>",
  });
  const calls: readonly Call[] = [
    { path: "/profile", schema: Profile },
    { path: "/messages", schema: MessageList },
    { path: `/messages/${delivered.id}?format=full`, schema: Message },
    {
      path: `/messages/${delivered.id}?format=metadata&metadataHeaders=From`,
      schema: Message,
    },
    { path: "/history?startHistoryId=1000", schema: HistoryList },
    { path: "/settings/sendAs", schema: SendAsList },
    { path: "/watch", body: { topicName: "fake" }, schema: WatchResponse },
    { path: "/messages/send", body: { raw: RAW }, schema: Sent },
  ];
  const found: string[] = [];
  for (const entry of calls) {
    const { status, body } = yield* Effect.promise(async () => {
      const response = await fetch(
        `${fake.baseUrl}/gmail/v1/users/me${entry.path}`,
        {
          method: entry.body === undefined ? "GET" : "POST",
          headers: {
            authorization: `Bearer ${granted.access_token}`,
            "content-type": "application/json",
          },
          ...(entry.body === undefined
            ? {}
            : { body: JSON.stringify(entry.body) }),
        }
      );
      return { status: response.status, body: await response.json() };
    });
    const decoded = Schema.decodeUnknownEither(
      entry.schema as Schema.Schema<unknown, unknown>
    )(body);
    if (status !== 200 || Either.isLeft(decoded)) {
      found.push(`${entry.path}: ${JSON.stringify(body).slice(0, 300)}`);
    }
  }
  return found;
}).pipe(Effect.provide(GmailFakeLive), Effect.scoped);

describe("Gmail fake responses", () => {
  test("decode with the Gmail client's own wire schemas", async () => {
    expect(await Effect.runPromise(failures)).toEqual([]);
  });
});
