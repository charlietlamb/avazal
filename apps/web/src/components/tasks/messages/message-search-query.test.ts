import { describe, expect, test } from "bun:test";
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
