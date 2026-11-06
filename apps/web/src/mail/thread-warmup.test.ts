import { afterEach, describe, expect, test } from "bun:test";
import { ThreadDetails } from "@avazal/schema/inbox-api";
import { QueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { threadQuery } from "@/mail/mail-queries";
import { PLACEHOLDER_THREAD } from "@/mail/placeholder-rows";
import { seedDetail } from "@/mail/thread-seed";
import { warmThreads } from "@/mail/thread-warmup";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const detail = (id: string) =>
  seedDetail({ ...PLACEHOLDER_THREAD, id, messageCount: 1 });

const serve = () => {
  const asked: string[][] = [];
  globalThis.fetch = ((path: string) => {
    const ids =
      new URL(path, "http://avazal.test").searchParams.get("ids")?.split(",") ??
      [];
    asked.push(ids);
    return Promise.resolve(
      Response.json(Schema.encodeSync(ThreadDetails)(ids.map(detail)))
    );
  }) as unknown as typeof fetch;
  return asked;
};

describe("warmThreads", () => {
  test("loads every uncached thread in one request and caches each detail", async () => {
    const asked = serve();
    const queryClient = new QueryClient();
    queryClient.setQueryData(threadQuery("cached").queryKey, detail("cached"));

    await warmThreads(queryClient, ["a", "cached", "b"]);

    expect(asked).toEqual([["a", "b"]]);
    expect(queryClient.getQueryData(threadQuery("b").queryKey)?.thread.id).toBe(
      "b"
    );
  });

  test("skips the request when every thread is already cached or warming", async () => {
    const asked = serve();
    const queryClient = new QueryClient();

    await Promise.all([
      warmThreads(queryClient, ["a"]),
      warmThreads(queryClient, ["a"]),
    ]);
    await warmThreads(queryClient, ["a"]);

    expect(asked).toEqual([["a"]]);
  });
});
