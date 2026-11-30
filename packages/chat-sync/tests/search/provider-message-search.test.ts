import { expect, test } from "bun:test";
import { Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import type { SearchParams } from "@avazal/schema/chat/api/search";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { RateLimited, Transient } from "@avazal/schema/providers/errors";
import { Duration, Effect, Option } from "effect";
import { providerMessageSearch } from "../../src/services/search/provider-message-search";
import type { Writer } from "../../src/services/writes/write-context";

const params: SearchParams = {
  workspaceId: ChatWorkspaceId.make("chws_one"),
  q: "needle",
  type: "messages",
  threads: false,
  sort: "relevant",
  limit: 20,
  provider: "always",
  page: 1,
};

const match = {
  conversationId: ExternalId.make("CUNIMPORTED"),
  messageId: ExternalId.make("1720000000.123456"),
  sentAt: new Date("2024-07-03"),
  authorId: ExternalId.make("UALICE"),
  content: { blocks: [] },
  threadRootId: null,
  channelName: "unimported",
  url: "https://example.slack.com/archives/CUNIMPORTED/p1720000000123456",
};

const writer = (searchMessages: ChatSession["searchMessages"]) =>
  ({
    run: (
      use: (chat: Pick<ChatSession, "searchMessages" | "memberInfo">) => unknown
    ) =>
      use({
        searchMessages,
        memberInfo: () => Effect.succeed({ changes: [], next: Option.none() }),
      }),
  }) as Writer;

test("returns accessible unimported references without local membership or local search", async () => {
  const page = await Effect.runPromise(
    providerMessageSearch(
      writer(() => Effect.succeed({ matches: [match], total: 21 })),
      params,
      null
    )
  );
  expect(page.remoteMessages).toEqual([match]);
  expect(page.messages).toEqual([]);
  expect(page.more).toBe(true);
  expect(page.provider).toBe("searched");
});

test("empty and single-character input never calls Slack", async () => {
  let calls = 0;
  const remote = writer(() => {
    calls++;
    return Effect.succeed({ matches: [], total: 0 });
  });
  for (const q of ["", " ", "x"]) {
    expect(
      (
        await Effect.runPromise(
          providerMessageSearch(remote, { ...params, q }, null)
        )
      ).provider
    ).toBe("unused");
  }
  expect(calls).toBe(0);
});

test("passes bounded pagination and never claims another page beyond the bound", async () => {
  let requested: unknown;
  const remote = writer((query) => {
    requested = query;
    return Effect.succeed({ matches: [], total: 10_001 });
  });
  const page = await Effect.runPromise(
    providerMessageSearch(remote, { ...params, limit: 200, page: 100 }, null)
  );
  expect(requested).toMatchObject({ count: 100, page: 100 });
  expect(page.more).toBe(false);
  expect(page.refine).toBe(true);
});

test("provider errors never disguise a cached subset as all-channel results", async () => {
  for (const [error, expected] of [
    [new Transient({ reason: "offline" }), "unavailable"],
    [new RateLimited({ retryAfter: Duration.seconds(1) }), "busy"],
  ] as const) {
    const page = await Effect.runPromise(
      providerMessageSearch(
        writer(() => Effect.fail(error)),
        params,
        null
      )
    );
    expect(page.provider).toBe(expected);
    expect(page.remoteMessages).toEqual([]);
    expect(page.messages).toEqual([]);
  }
  const rejected = {
    run: () => Effect.fail(new Rejected({ reason: "reconnect" })),
  } as unknown as Writer;
  expect(
    (await Effect.runPromise(providerMessageSearch(rejected, params, null)))
      .provider
  ).toBe("unavailable");
});
