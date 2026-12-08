import { afterEach, describe, expect, test } from "bun:test";
import { ThreadDetail } from "@avazal/schema/mail/ai";
import { ThreadDetails } from "@avazal/schema/mail/api/inbox";
import { MailThreadWireId } from "@avazal/schema/mail/wire-ids";
import { QueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { isLongLived } from "@/data/policy";
import { threadQuery } from "@/mail/data/mail-queries";
import { PLACEHOLDER_THREAD } from "@/mail/list/placeholder-rows";
import { seedDetail } from "@/mail/threads/thread-seed";
import { warmThreads } from "@/mail/threads/thread-warmup";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const detail = (id: string) =>
  seedDetail({
    ...PLACEHOLDER_THREAD,
    id: MailThreadWireId.make(id),
    messageCount: 1,
  });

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
    const { queryKey } = threadQuery("b");
    expect(queryClient.getQueryData(queryKey)?.thread.id).toBe(
      MailThreadWireId.make("b")
    );
    const warmed = queryClient.getQueryCache().find({ queryKey });
    expect(warmed && isLongLived(warmed)).toBe(true);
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

  test("warms images only for threads the reader has already opened", async () => {
    const loaded: string[] = [];
    const realImage = globalThis.Image;
    globalThis.Image = class {
      set src(source: string) {
        loaded.push(source);
      }
    } as unknown as typeof Image;
    const withImage = (id: string, unread: boolean) => {
      const seeded = detail(id);
      return {
        ...seeded,
        thread: { ...seeded.thread, unread },
        messages: seeded.messages.map((message) => ({
          ...message,
          html: `<img src="/v1/mail/images/sig?u=${id}">`,
        })),
      };
    };
    globalThis.fetch = (() =>
      Promise.resolve(
        Response.json(
          Schema.encodeSync(ThreadDetails)([
            withImage("opened", false),
            withImage("unopened", true),
          ])
        )
      )) as unknown as typeof fetch;

    await warmThreads(new QueryClient(), ["opened", "unopened"]);
    globalThis.Image = realImage;

    expect(loaded).toEqual(["/v1/mail/images/sig?u=opened"]);
  });

  test("falls back to a few single thread requests when the API has no batch endpoint", async () => {
    const asked: string[] = [];
    globalThis.fetch = ((path: string) => {
      asked.push(new URL(path, "http://avazal.test").pathname);
      if (path.includes("thread-details")) {
        return Promise.resolve(new Response("{}", { status: 404 }));
      }
      const id = decodeURIComponent(path.split("/").at(-1) ?? "");
      return Promise.resolve(
        Response.json(Schema.encodeSync(ThreadDetail)(detail(id)))
      );
    }) as unknown as typeof fetch;
    const queryClient = new QueryClient();

    await warmThreads(queryClient, ["c", "d", "e", "f"]);
    await warmThreads(queryClient, ["g"]);

    expect(asked).toEqual([
      "/v1/mail/thread-details",
      "/v1/mail/threads/c",
      "/v1/mail/threads/d",
      "/v1/mail/threads/e",
      "/v1/mail/threads/g",
    ]);
    expect(queryClient.getQueryData(threadQuery("e").queryKey)?.thread.id).toBe(
      MailThreadWireId.make("e")
    );
  });
});
