import { expect, test } from "bun:test";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ApiError } from "@/lib/network/api";
import { useReadRecovery } from "@/lib/network/use-read-recovery";
import { renderHook, withDom } from "@/testing/render-hook";

test("observers share cooldown and one recovery flight, then reset for another identity", async () => {
  const window = new Window();
  const names = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const previous = names.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  for (const [index, name] of names.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: [window, window.document, true][index],
    });
  }
  const client = new QueryClient();
  const root = createRoot(window.document.createElement("div") as never);
  const views: ReturnType<typeof useReadRecovery>[] = [];
  const calls: string[] = [];
  let failed = true;
  function Probe({
    identity,
    slot,
  }: {
    readonly identity: string;
    readonly slot: number;
  }) {
    const read = useQuery({
      queryKey: ["recovery", identity],
      retry: false,
      retryOnMount: false,
      staleTime: Number.POSITIVE_INFINITY,
      refetchOnMount: (query) => query.state.status !== "error",
      queryFn: async () => {
        calls.push(identity);
        await Bun.sleep(10);
        if (failed) {
          throw new ApiError("/comments", 422, {
            _tag: "ChatRejected",
            reason: "Slack is busy. Try again in 1s",
            reconnect: false,
          });
        }
        return identity;
      },
    });
    views[slot] = useReadRecovery(read, ["recovery", identity]);
    return null;
  }
  const render = (identity: string, count = 2) =>
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          {Array.from({ length: count }, (_, slot) => (
            <Probe identity={identity} key={slot} slot={slot} />
          ))}
        </QueryClientProvider>
      );
    });
  try {
    await render("first");
    await act(() => Bun.sleep(40));
    expect(calls).toEqual(["first"]);
    expect(views.map((view) => view.retryDisabled)).toEqual([true, true]);
    expect(views[0]?.retryLabel).toBe("Retry in 1s");
    await act(async () => {
      await views[0]?.retry();
    });
    expect(calls).toHaveLength(1);
    await render("first", 3);
    expect(calls).toHaveLength(1);
    await act(() => Bun.sleep(1100));
    failed = false;
    await act(async () => {
      await Promise.all(views.map((view) => view.retry()));
    });
    await act(() => Bun.sleep(20));
    expect(calls).toEqual(["first", "first"]);
    expect(views.every((view) => !view.retryDisabled)).toBe(true);
    await render("second");
    await act(() => Bun.sleep(30));
    expect(calls).toEqual(["first", "first", "second"]);
    expect(client.getQueryData(["recovery", "second"])).toBe("second");
  } finally {
    await act(() => root.unmount());
    client.clear();
    await Bun.sleep(20);
    for (const [index, name] of names.entries()) {
      const descriptor = previous[index];
      if (descriptor) {
        Object.defineProperty(globalThis, name, descriptor);
      } else {
        Reflect.deleteProperty(globalThis, name);
      }
    }
    await window.happyDOM.abort();
  }
});

test("a retained retry callback respects a subsequent longer query cooldown", () =>
  withDom(async () => {
    const client = new QueryClient();
    let calls = 0;
    const hook = await renderHook(
      () =>
        useReadRecovery(
          useQuery({
            queryKey: ["retained-retry"],
            retry: false,
            queryFn: () => {
              calls += 1;
              if (calls > 1) {
                throw new ApiError("/comments", 422, {
                  _tag: "ChatRejected",
                  reason: "Slack is busy. Try again in 60s",
                });
              }
              return Promise.resolve("loaded");
            },
          }),
          ["retained-retry"]
        ),
      (children) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    );
    try {
      await act(() => Bun.sleep(20));
      const retry = hook.current().retry;
      expect(hook.current().retryDisabled).toBe(false);
      await act(async () => {
        await retry();
      });
      await act(() => Bun.sleep(20));
      expect(calls).toBe(2);
      expect(hook.current().retryLabel).toBe("Retry in 60s");
      expect(hook.current().retryDisabled).toBe(true);
      await act(async () => {
        await retry();
      });
      expect(calls).toBe(2);
    } finally {
      await hook.unmount();
      client.clear();
      await Bun.sleep(20);
    }
  }));

test("retained retry reads a cache failure before the observer rerenders", () =>
  withDom(async () => {
    const client = new QueryClient();
    const key = ["immediate-error"];
    let calls = 0;
    const hook = await renderHook(
      () =>
        useReadRecovery(
          useQuery({
            queryKey: key,
            retry: false,
            queryFn: () => Promise.resolve(++calls),
          }),
          key
        ),
      (children) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    );
    try {
      await act(() => Bun.sleep(20));
      const retry = hook.current().retry;
      const query = client.getQueryCache().find({ queryKey: key, exact: true });
      expect(query).toBeDefined();
      await act(async () => {
        query?.setState({
          status: "error",
          error: new ApiError("/comments", 422, {
            _tag: "ChatRejected",
            reason: "Slack is busy. Try again in 60s",
          }),
          errorUpdatedAt: Date.now(),
          fetchStatus: "idle",
        });
        expect(hook.current().retryDisabled).toBe(false);
        await retry();
      });
      expect(calls).toBe(1);
    } finally {
      await hook.unmount();
      client.clear();
      await Bun.sleep(20);
    }
  }));

test("a callback retained for identity A never refetches identity B", () =>
  withDom(async () => {
    const client = new QueryClient();
    let identity = "A";
    const calls: string[] = [];
    const hook = await renderHook(
      () => {
        const current = identity;
        const queryKey = ["identity-retry", current];
        return useReadRecovery(
          useQuery({
            queryKey,
            retry: false,
            queryFn: () => {
              calls.push(current);
              return Promise.resolve(current);
            },
          }),
          queryKey
        );
      },
      (children) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    );
    try {
      await act(() => Bun.sleep(20));
      const retryA = hook.current().retry;
      identity = "B";
      await hook.rerender();
      await act(() => Bun.sleep(20));
      expect(calls).toEqual(["A", "B"]);
      await act(async () => {
        await retryA();
      });
      expect(calls).toEqual(["A", "B"]);
      await act(async () => {
        await hook.current().retry();
      });
      expect(calls).toEqual(["A", "B", "B"]);
    } finally {
      await hook.unmount();
      client.clear();
      await Bun.sleep(20);
    }
  }));
