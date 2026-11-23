import { describe, expect, spyOn, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { placeholderSearch } from "@/chat/search/search-placeholder";
import { messageSearchQuery } from "@/components/tasks/messages/message-search-query";
import { messageSearchRefQuery } from "@/components/tasks/messages/message-search-ref-query";

const page = { ...placeholderSearch(new Date(0)), more: true };

describe("Todo message search query", () => {
  test("isolates picker queries and does not reuse previous results", () => {
    const options = messageSearchQuery(null, "launch");
    expect([...options.queryKey]).toEqual([
      "chat",
      null,
      "search",
      "todo-message-picker",
      "launch",
    ]);
    expect(options.staleTime).toBe(30_000);
    expect(options.retry).toBe(false);
    expect(options.placeholderData).toBeUndefined();
    expect(options.refetchInterval).toBeUndefined();
    expect(messageSearchQuery(null, "release").queryKey).not.toEqual(
      options.queryKey
    );
  });

  test("stops pagination when results end or five pages have loaded", () => {
    const next = messageSearchQuery(null, "launch").getNextPageParam;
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
    "https://example.slack.com/archives/C123/p1234567890123456"
  );
  expect(options.staleTime).toBe(0);
  expect(options.gcTime).toBe(0);
  expect(options.refetchOnMount).toBe("always");
  expect(options.retry).toBe(false);
});

describe("saved remote reference endpoint", () => {
  const workspaceId = ChatWorkspaceId.make("chws_fixture");
  const url =
    "https://example.slack.com/archives/C123/p1234567890123456?thread_ts=1234567890.111111";

  test("parses the external target and only treats searched null as unavailable", async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ message: null, provider: "searched" })
    );
    const client = new QueryClient();
    try {
      expect(
        await client.fetchQuery(messageSearchRefQuery(workspaceId, url))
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
          client.fetchQuery(messageSearchRefQuery(workspaceId, url))
        ).rejects.toThrow("Retry loading");
      }
      fetch.mockResolvedValueOnce(
        Response.json({ message: null, provider: "searched" })
      );
      expect(
        await client.fetchQuery(messageSearchRefQuery(workspaceId, url))
      ).toMatchObject({ message: null, provider: "searched" });
      expect(fetch).toHaveBeenCalledTimes(4);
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
            "https://example.com/archives/C123/p1234567890123456"
          )
        )
      ).rejects.toThrow("Invalid Slack message link");
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
      client.clear();
    }
  });
});
