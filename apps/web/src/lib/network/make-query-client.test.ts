import { describe, expect, test } from "bun:test";
import { type QueryKey, QueryObserver } from "@tanstack/react-query";
import type { AppErrorTag } from "@/errors/app-error";
import type { ErrorToast } from "@/errors/error-copy";
import { LedgerError } from "@/ledger/api/ledger-error";
import { ApiError } from "@/lib/network/api";
import type { ConnectivityStatus } from "@/lib/network/connectivity";
import {
  makeQueryClient,
  type QueryErrorRule,
} from "@/lib/network/make-query-client";

const fakeConnectivity = () => {
  let status: ConnectivityStatus = "online";
  const listeners = new Set<() => void>();
  const failures = { count: 0 };
  return {
    failures,
    become: (next: ConnectivityStatus) => {
      status = next;
      for (const listener of listeners) {
        listener();
      }
    },
    failed: () => {
      failures.count += 1;
    },
    status: () => status,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

const clientWith = (
  rules: readonly QueryErrorRule[],
  connectivity = fakeConnectivity()
) => {
  const toasts: AppErrorTag[] = [];
  const presented: ErrorToast[] = [];
  const client = makeQueryClient({
    connectivity,
    rules,
    toasts: {
      appError: (error) => toasts.push(error._tag),
      present: (toast) => presented.push(toast),
    },
  });
  return { client, connectivity, presented, toasts };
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
  error: unknown,
  options: {
    readonly mutationKey?: QueryKey;
    readonly onError?: () => void;
  } = {}
) =>
  client
    .getMutationCache()
    .build(client, { ...options, mutationFn: () => Promise.reject(error) })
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

  test("a read that can't reach Avazal reports the failure instead of toasting", async () => {
    const { client, connectivity, toasts } = clientWith([]);
    for (const failure of [
      new ApiError("/v1/test", 503),
      new TypeError("Failed to fetch"),
    ]) {
      await client
        .fetchQuery({
          queryKey: ["unreachable", failure.message],
          queryFn: () => Promise.reject(failure),
          retry: false,
        })
        .catch(() => undefined);
    }
    expect(toasts).toEqual([]);
    expect(connectivity.failures.count).toBe(2);
  });

  test("an aborted read or write shows nothing", async () => {
    const { client, toasts } = clientWith([]);
    const aborted = new DOMException("left the page", "AbortError");
    await client
      .fetchQuery({
        queryKey: ["aborted"],
        queryFn: () => Promise.reject(aborted),
      })
      .catch(() => undefined);
    await failMutation(client, aborted);
    expect(toasts).toEqual([]);
  });

  test("nothing retries while Avazal is down", async () => {
    const { client, connectivity } = clientWith([]);
    connectivity.become("unreachable");
    let calls = 0;
    await client
      .fetchQuery({
        queryKey: ["down"],
        queryFn: () => {
          calls += 1;
          return Promise.reject(new TypeError("Failed to fetch"));
        },
      })
      .catch(() => undefined);
    expect(calls).toBe(1);
  });

  test("a Ledger failure that can't succeed on retry is asked once", async () => {
    const { client } = clientWith([]);
    const counts: number[] = [];
    for (const status of [501, 405, 422]) {
      let calls = 0;
      await client
        .fetchQuery({
          queryKey: ["permanent", status],
          queryFn: () => {
            calls += 1;
            return Promise.reject(new LedgerError("sample.op", status));
          },
        })
        .catch(() => undefined);
      counts.push(calls);
    }
    expect(counts).toEqual([1, 1, 1]);
  });

  test("Ledger timeouts and server errors still retry", async () => {
    const { client } = clientWith([]);
    const counts: number[] = [];
    for (const error of [
      new LedgerError("events.get", 408),
      new LedgerError("events.get", 500),
      new ApiError("/v1/test", 501),
    ]) {
      let calls = 0;
      await client
        .fetchQuery({
          queryKey: ["transient", counts.length],
          queryFn: () => {
            calls += 1;
            return Promise.reject(error);
          },
          retryDelay: 0,
        })
        .catch(() => undefined);
      counts.push(calls);
    }
    expect(counts).toEqual([4, 4, 4]);
  });

  test("recovery refetches failed queries on screen, clearing inline errors", async () => {
    const { client, connectivity } = clientWith([]);
    let calls = 0;
    const observer = new QueryObserver(client, {
      queryKey: ["panel"],
      queryFn: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new ApiError("/v1/panel", 503))
          : Promise.resolve("loaded");
      },
      meta: { inlineErrors: true },
      retry: false,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await new Promise((done) => setTimeout(done, 0));
    expect(observer.getCurrentResult().status).toBe("error");
    connectivity.become("failing");
    connectivity.become("online");
    await new Promise((done) => setTimeout(done, 0));
    expect(observer.getCurrentResult().data).toBe("loaded");
    unsubscribe();
  });

  test("a failed write that can't reach Avazal goes to the error toast", async () => {
    const { client, toasts } = clientWith([]);
    await failMutation(client, new TypeError("Failed to fetch"));
    expect(toasts).toEqual(["Network"]);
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

  test("a Ledger write that toasts its own failure gets no second toast", async () => {
    const { client, toasts } = clientWith([]);
    const shown: string[] = [];
    await failMutation(client, new LedgerError("keys.revoke", 500), {
      mutationKey: ["ledger", "keys", "revoke"],
      onError: () => shown.push("Couldn’t revoke that key"),
    });
    expect(shown).toEqual(["Couldn’t revoke that key"]);
    expect(toasts).toEqual([]);
  });

  test("a Ledger write without its own error handling still toasts", async () => {
    const { client, toasts } = clientWith([]);
    await failMutation(client, new ApiError("/v1/test", 409), {
      mutationKey: ["ledger", "inbox", "unmark"],
    });
    expect(toasts).toEqual(["Conflict"]);
  });

  test("a Workspace write that only rolls back still toasts", async () => {
    const { client, toasts } = clientWith([]);
    await failMutation(client, new ApiError("/v1/test", 409), {
      mutationKey: ["tasks", "create"],
      onError: () => undefined,
    });
    expect(toasts).toEqual(["Conflict"]);
  });
});

test("network recovery does not refetch access, rate-limit, or decode failures", async () => {
  const { client, connectivity } = clientWith([]);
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
    await new Promise((done) => setTimeout(done, 0));
    connectivity.become("unreachable");
    connectivity.become("online");
    await new Promise((done) => setTimeout(done, 0));
    expect(requests).toEqual([1, 1, 1, 2]);
    expect(client.getQueryData(["reconnect-isolation", 3])).toBe("recovered");
  } finally {
    for (const stop of stops) {
      stop();
    }
    client.clear();
  }
});
