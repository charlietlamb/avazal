import { describe, expect, spyOn, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { placeholderSearch } from "@/chat/search/search-placeholder";
import { messageSearchQuery } from "@/components/tasks/messages/message-search-query";
import { messageSearchRefQuery } from "@/components/tasks/messages/message-search-ref-query";

const page = { ...placeholderSearch(new Date(0)), more: true };

describe("Todo message search query", () => {
  test("isolates picker queries and does not reuse previous results", () => {
    const options = messageSearchQuery(null, "launch", null);
    expect([...options.queryKey]).toEqual([
      "chat",
      null,
      "search",
      "todo-message-picker",
      "launch",
      null,
    ]);
    expect(options.staleTime).toBe(30_000);
    expect(options.retry).toBe(false);
    expect(options.placeholderData).toBeUndefined();
    expect(options.refetchInterval).toBeUndefined();
    expect(messageSearchQuery(null, "release", null).queryKey).not.toEqual(
      options.queryKey
    );
  });

  test("stops pagination when results end or five pages have loaded", () => {
    const next = messageSearchQuery(null, "launch", null).getNextPageParam;
    expect(next?.(page, [page], 1, [1])).toBe(2);
    expect(next?.({ ...page, more: false }, [page], 1, [1])).toBeUndefined();
    expect(
      next?.(
        page,
        Array.from({ length: 5 }, () => page),
        5,
        [1, 2, 3, 4, 5]
      )
    ).toBeUndefined();
  });
});

test("saved remote references revalidate rather than retaining permission-sensitive previews", () => {
  const options = messageSearchRefQuery(
    null,
    "https://example.slack.com/archives/C123/p1234567890123456",
    null
  );
  expect(options.staleTime).toBe(0);
  expect(options.gcTime).toBe(0);
  expect(options.refetchOnMount).toBe("always");
  expect(options.retry).toBe(false);
});

describe("saved remote reference endpoint", () => {
  const workspaceId = ChatWorkspaceId.make("chws_fixture");
  const me = ExternalId.make("UA");
  const url =
    "https://example.slack.com/archives/C123/p1234567890123456?thread_ts=1234567890.111111";

  test("parses the external target and only treats searched null as unavailable", async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ message: null, provider: "searched" })
    );
    const client = new QueryClient();
    try {
      expect(
        await client.fetchQuery(messageSearchRefQuery(workspaceId, url, me))
      ).toMatchObject({ message: null, provider: "searched" });
      const [path, init] = fetch.mock.calls[0] ?? [];
      const request = new URL(String(path), "https://avazal.test");
      expect(request.pathname).toBe("/v1/chat/search/message");
      expect(Object.fromEntries(request.searchParams)).toEqual({
        workspaceId,
        conversationId: "C123",
        messageId: "1234567890.123456",
        threadRootId: "1234567890.111111",
      });
      expect(init?.cache).toBe("no-store");
    } finally {
      fetch.mockRestore();
      client.clear();
    }
  });

  test("provider failures reject and a subsequent retry makes a fresh request", async () => {
    const fetch = spyOn(globalThis, "fetch");
    const client = new QueryClient();
    try {
      for (const provider of ["busy", "unavailable", "unused"]) {
        fetch.mockResolvedValueOnce(Response.json({ message: null, provider }));
        await expect(
          client.fetchQuery(messageSearchRefQuery(workspaceId, url, me))
        ).rejects.toMatchObject({
          _tag: "MessageProviderUnavailable",
          provider,
          message: "Slack is busy or unavailable. Retry loading this message.",
        });
      }
      fetch.mockResolvedValueOnce(
        Response.json({ message: null, provider: "searched" })
      );
      expect(
        await client.fetchQuery(messageSearchRefQuery(workspaceId, url, me))
      ).toMatchObject({ message: null, provider: "searched" });
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally {
      fetch.mockRestore();
      client.clear();
    }
  });

  test("requires a workspace even for an imperative fetch", async () => {
    const fetch = spyOn(globalThis, "fetch");
    const client = new QueryClient();
    try {
      await expect(
        client.fetchQuery(messageSearchRefQuery(null, url, me))
      ).rejects.toMatchObject({
        _tag: "ChatWorkspaceRequired",
        reason: "LoadMessage",
      });
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
      client.clear();
    }
  });

  test("rejects invalid links before contacting the server", async () => {
    const fetch = spyOn(globalThis, "fetch");
    const client = new QueryClient();
    try {
      await expect(
        client.fetchQuery(
          messageSearchRefQuery(
            workspaceId,
            "https://example.com/archives/C123/p1234567890123456",
            me
          )
        )
      ).rejects.toMatchObject({
        _tag: "MessageReferenceFailure",
        reason: "InvalidLink",
        message: "Invalid Slack message link",
      });
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
      client.clear();
    }
  });
});

test("search and saved-reference caches isolate Slack identities within a workspace", () => {
  const workspaceId = ChatWorkspaceId.make("chws_fixture");
  const a = ExternalId.make("UA");
  const b = ExternalId.make("UB");
  const url = "https://example.slack.com/archives/C123/p1234567890123456";
  expect(messageSearchQuery(workspaceId, "launch", a).queryKey).not.toEqual(
    messageSearchQuery(workspaceId, "launch", b).queryKey
  );
  expect(messageSearchRefQuery(workspaceId, url, a).queryKey).not.toEqual(
    messageSearchRefQuery(workspaceId, url, b).queryKey
  );
});
