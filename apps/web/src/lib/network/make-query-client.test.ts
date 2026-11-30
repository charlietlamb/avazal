import { describe, expect, test } from "bun:test";
import type { QueryKey } from "@tanstack/react-query";
import type { AppErrorTag } from "@/errors/app-error";
import type { ErrorToast } from "@/errors/error-copy";
import { ApiError } from "@/lib/network/api";
import {
  makeQueryClient,
  type QueryErrorRule,
} from "@/lib/network/make-query-client";

const clientWith = (rules: readonly QueryErrorRule[]) => {
  const toasts: AppErrorTag[] = [];
  const presented: ErrorToast[] = [];
  const client = makeQueryClient({
    rules,
    toasts: {
      appError: (error) => toasts.push(error._tag),
      present: (toast) => presented.push(toast),
    },
  });
  return { client, presented, toasts };
};

const failQuery = (
  client: ReturnType<typeof clientWith>["client"],
  queryKey: QueryKey,
  status: number,
  meta?: { readonly inlineErrors: true }
) =>
  client
    .fetchQuery({
      queryKey,
      queryFn: () => Promise.reject(new ApiError("/v1/test", status)),
      ...(meta ? { meta } : {}),
    })
    .catch(() => undefined);

const failMutation = (
  client: ReturnType<typeof clientWith>["client"],
  error: unknown
) =>
  client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(error) })
    .execute(undefined)
    .catch(() => undefined);

describe("makeQueryClient", () => {
  test("a refetch keeps unchanged objects with Dates, and replaces changed ones", async () => {
    const { client } = clientWith([]);
    const page = (edited: string | null) => [
      { id: "1", sentAt: new Date("2026-11-29T12:00:00Z"), editedAt: null },
      {
        id: "2",
        sentAt: new Date("2026-11-29T12:01:00Z"),
        editedAt: edited === null ? null : new Date(edited),
      },
    ];
    const fetchPage = async (edited: string | null) => {
      await client.fetchQuery({
        queryKey: ["messages"],
        queryFn: () => Promise.resolve(page(edited)),
        staleTime: 0,
      });
      return client.getQueryData<ReturnType<typeof page>>(["messages"]) ?? [];
    };
    const [first, second] = await fetchPage(null);
    const [kept, changed] = await fetchPage("2026-11-29T12:05:00Z");
    expect(kept).toBe(first);
    expect(changed).not.toBe(second);
    expect(changed?.sentAt).toBe(second?.sentAt);
  });

  test("a NotFound a rule claims shows no toast", async () => {
    const claimed: QueryKey[] = [];
    const { client, toasts } = clientWith([
      {
        notFound: (queryKey) => {
          claimed.push(queryKey);
          return true;
        },
      },
    ]);
    await failQuery(client, ["chat", "ws", "messages"], 404);
    expect(claimed).toEqual([["chat", "ws", "messages"]]);
    expect(toasts).toEqual([]);
  });

  test("a NotFound no rule claims toasts once per query", async () => {
    const { client, toasts } = clientWith([{ notFound: () => false }]);
    await failQuery(client, ["mail", "thread"], 404);
    await failQuery(client, ["mail", "thread"], 404);
    expect(toasts).toEqual(["NotFound"]);
  });

  test("other failures never reach the NotFound rules", async () => {
    const claimed: QueryKey[] = [];
    const { client, toasts } = clientWith([
      {
        notFound: (queryKey) => {
          claimed.push(queryKey);
          return true;
        },
      },
    ]);
    await failQuery(client, ["chat", "ws", "messages"], 403);
    expect(claimed).toEqual([]);
    expect(toasts).toEqual(["Forbidden"]);
  });

  test("a FeatureOff query refreshes features instead of toasting", async () => {
    let refreshed = 0;
    const { client, toasts } = clientWith([
      {
        featureOff: () => {
          refreshed += 1;
          return true;
        },
      },
    ]);
    await client
      .fetchQuery({
        queryKey: ["mail", "threads"],
        queryFn: () =>
          Promise.reject(
            new ApiError("/v1/mail/threads", 403, {
              _tag: "FeatureOff",
              feature: "gmail",
              message: "This feature is not enabled for this workspace",
            })
          ),
      })
      .catch(() => undefined);
    expect(refreshed).toBe(1);
    expect(toasts).toEqual([]);
  });

  test("an inline query failure shows nothing", async () => {
    const { client, toasts } = clientWith([]);
    await failQuery(client, ["mail", "thread"], 403, { inlineErrors: true });
    expect(toasts).toEqual([]);
  });

  test("an unconfirmed write shows the rule's reason instead of an error toast", async () => {
    const { client, presented, toasts } = clientWith([
      { unconfirmed: () => null },
      { unconfirmed: () => "Slack may have posted it" },
    ]);
    await failMutation(client, new Error("rejected"));
    expect(toasts).toEqual([]);
    expect(presented).toEqual([
      {
        action: null,
        description: null,
        details: null,
        id: "unconfirmed:Slack may have posted it",
        title: "Slack may have posted it",
      },
    ]);
  });

  test("a failed write with no unconfirmed reason shows the error toast", async () => {
    const { client, presented, toasts } = clientWith([
      { unconfirmed: () => null },
    ]);
    await failMutation(client, new ApiError("/v1/test", 409));
    expect(presented).toEqual([]);
    expect(toasts).toEqual(["Conflict"]);
  });
});

test("network recovery does not refetch access, rate-limit, or decode failures", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = Object.assign(
    () => Promise.resolve(Response.json({ ok: true })),
    { preconnect: originalFetch.preconnect }
  );
  const { client } = clientWith([]);
  const { QueryObserver } = await import("@tanstack/react-query");
  const requests = [0, 0, 0, 0];
  const errors = [
    new ApiError("/detail", 401),
    new ApiError("/comments", 422, {
      _tag: "ChatRejected",
      reason: "Slack is busy. Try again in 60s",
      reconnect: false,
    }),
    new Error("Malformed detail payload"),
    new ApiError("/detail", 502, { _tag: "ServerUnreachable" }),
  ];
  const stops = errors.map((error, index) => {
    const observer = new QueryObserver(client, {
      queryKey: ["reconnect-isolation", index],
      retry: false,
      refetchOnMount: false,
      meta: { inlineErrors: true },
      queryFn: () => {
        requests[index] = (requests[index] ?? 0) + 1;
        return index === 3 && requests[index] === 2
          ? Promise.resolve("recovered")
          : Promise.reject(error);
      },
    });
    return observer.subscribe(() => undefined);
  });
  try {
    await Bun.sleep(3300);
    expect(requests).toEqual([1, 1, 1, 2]);
    expect(client.getQueryData(["reconnect-isolation", 3])).toBe("recovered");
  } finally {
    for (const stop of stops) {
      stop();
    }
    client.clear();
    globalThis.fetch = originalFetch;
  }
});
