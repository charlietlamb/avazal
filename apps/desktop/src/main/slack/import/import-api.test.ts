import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either } from "effect";
import type { CookieJar } from "../../auth/cookie-jar";
import { makeImportApi } from "./import-api";

const jarWith = (merged: string[][]): CookieJar =>
  ({
    header: () => "avazal.session=abc",
    merge: (cookies: readonly string[]) => merged.push([...cookies]),
    clear: () => undefined,
    flushed: () => Promise.resolve(),
    writing: () => false,
  }) as CookieJar;

const connections = [
  {
    workspace: { id: "chws_T1", provider: "slack", externalId: "T1" },
    account: { memberId: "U1", status: "active" },
  },
  {
    workspace: { id: "chws_T2", provider: "slack", externalId: "T2" },
    account: { memberId: "U2", status: "reauth" },
  },
  {
    workspace: { id: "chws_M1", provider: "teams", externalId: "M1" },
    account: { memberId: "U3", status: "active" },
  },
];

const apiResponding = (
  respond: () => Response,
  seen: { url: string; init: RequestInit }[] = [],
  merged: string[][] = []
) =>
  makeImportApi({
    apiUrl: "http://api.test",
    jar: jarWith(merged),
    request: (url, init) => {
      seen.push({ url, init });
      return Promise.resolve(respond());
    },
  });

describe("import api", () => {
  test("lists only active Slack connections with auth headers", async () => {
    const merged: string[][] = [];
    const seen: { url: string; init: RequestInit }[] = [];
    const api = apiResponding(
      () =>
        new Response(JSON.stringify(connections), {
          headers: { "set-cookie": "avazal.session=next" },
        }),
      seen,
      merged
    );
    const listed: readonly unknown[] = await Effect.runPromise(api.connections);
    expect(listed).toEqual([
      { workspaceId: "chws_T1", teamId: "T1", memberId: "U1" },
    ]);
    const headers = seen[0]?.init.headers as Record<string, string>;
    expect({
      url: seen[0]?.url,
      cookie: headers.cookie,
      origin: headers["electron-origin"],
      merged,
    }).toEqual({
      url: "http://api.test/v1/chat/workspaces",
      cookie: "avazal.session=abc",
      origin: "com.avazal.desktop:/",
      merged: [["avazal.session=next"]],
    });
  });

  test("imports a validated snapshot and returns the result", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const api = apiResponding(
      () =>
        Response.json({
          following: 2,
          unfollowed: 0,
          behind: [{ conversationId: "C1", rootId: "1.1" }],
          skipped: 1,
        }),
      seen
    );
    const result = await Effect.runPromise(
      api.importThreads("chws_T1", {
        memberId: "U1",
        threads: [{ conversationId: "C1", rootId: "1.1", lastRead: null }],
      })
    );
    expect({
      result,
      url: seen[0]?.url,
      method: seen[0]?.init.method,
      body: JSON.parse(String(seen[0]?.init.body)),
    }).toEqual({
      result: {
        following: 2,
        unfollowed: 0,
        behind: [
          {
            conversationId: ExternalId.make("C1"),
            rootId: ExternalId.make("1.1"),
          },
        ],
        skipped: 1,
      },
      url: "http://api.test/v1/chat/workspaces/chws_T1/followed-threads",
      method: "PUT",
      body: {
        memberId: "U1",
        threads: [{ conversationId: "C1", rootId: "1.1", lastRead: null }],
      },
    });
  });

  test("validates realtime POSTs and accepts an empty 204 response", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const api = apiResponding(() => new Response(null, { status: 204 }), seen);
    const event = {
      workspaceId: "chws_T1",
      channelId: "C1",
      memberId: "U1",
    } as const;
    const invalid = await Effect.runPromise(
      Effect.either(api.typingSeen({ ...event, channelId: "" }))
    );
    expect(Either.isLeft(invalid) && invalid.left._tag).toBe(
      "ImportApiMalformed"
    );
    expect(seen).toHaveLength(0);
    await Effect.runPromise(api.typingSeen(event));
    expect(seen[0]?.url).toBe("http://api.test/v1/realtime/slack-typing");
    expect(seen[0]?.init.method).toBe("POST");
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual(event);
  });

  test("fails with the status of a non-ok response", async () => {
    const api = apiResponding(() => new Response("no", { status: 401 }));
    const result = await Effect.runPromise(Effect.either(api.connections));
    expect(
      Either.isLeft(result) && result.left._tag === "ImportApiFailed"
        ? result.left.status
        : null
    ).toBe(401);
  });

  test("tells a malformed response apart from a failed one", async () => {
    const api = apiResponding(() => Response.json([{ workspace: 1 }]));
    const result = await Effect.runPromise(Effect.either(api.connections));
    expect(Either.isLeft(result) && result.left._tag).toBe(
      "ImportApiMalformed"
    );
  });

  test("a rejected message batch is its own failure", async () => {
    const api = apiResponding(() => new Response("no", { status: 422 }));
    const result = await Effect.runPromise(Effect.either(api.plan("chws_T1")));
    const batch = await Effect.runPromise(
      Effect.either(
        api.importBatch("chws_T1", {
          memberId: ExternalId.make("U1"),
          conversationId: ExternalId.make("C1"),
          messages: [],
        })
      )
    );
    expect([
      Either.isLeft(result) && result.left._tag,
      Either.isLeft(batch) && batch.left._tag,
    ]).toEqual(["ImportApiFailed", "ImportRejected"]);
  });
});
