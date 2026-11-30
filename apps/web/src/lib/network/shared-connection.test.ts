import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { chatKeys } from "@/chat/data/chat-keys";
import { useChatEvents } from "@/chat/realtime/use-chat-events";
import type { EventStreamSource } from "@/lib/network/event-stream";
import { shareConnection } from "@/lib/network/shared-connection";

describe("shared connection", () => {
  test("opens once per key and closes after the last release", () => {
    let opened = 0;
    let closed = 0;
    const connect = () => {
      opened += 1;
      return () => {
        closed += 1;
      };
    };
    const first = shareConnection("a", connect);
    const second = shareConnection("a", connect);
    const other = shareConnection("b", connect);
    expect(opened).toBe(2);
    first();
    first();
    expect(closed).toBe(0);
    second();
    expect(closed).toBe(1);
    shareConnection("a", connect)();
    expect(opened).toBe(3);
    other();
    expect(closed).toBe(3);
  });

  test("a lingering connection survives a quick switch and closes when the linger ends", async () => {
    let opened = 0;
    let closed = 0;
    const connect = () => {
      opened += 1;
      return () => {
        closed += 1;
      };
    };
    shareConnection("linger", connect, 5)();
    expect(closed).toBe(0);
    const back = shareConnection("linger", connect, 5);
    await Bun.sleep(10);
    expect([opened, closed]).toEqual([1, 0]);
    back();
    await Bun.sleep(10);
    expect([opened, closed]).toEqual([1, 1]);
  });
});

const workspaceId = ChatWorkspaceId.make("chws_shared_refresh");

function ChatSubscription() {
  useChatEvents(workspaceId);
  return null;
}

test("chat subscriptions share one stream across view switches and leave reads to the event log", async () => {
  const window = new Window();
  let opened = 0;
  let closed = 0;
  class Source implements EventStreamSource {
    readonly readyState = 0;
    onopen = null;
    onmessage = null;
    onerror = null;
    constructor() {
      opened += 1;
    }
    addEventListener = () => undefined;
    close() {
      closed += 1;
    }
  }
  const globals = [
    "window",
    "document",
    "EventSource",
    "IS_REACT_ACT_ENVIRONMENT",
  ] as const;
  const previous = globals.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  const install = [window, window.document, Source, true];
  for (const [index, name] of globals.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: install[index],
    });
  }
  const client = new QueryClient();
  const requests = { sidebar: 0, threads: 0 };
  const observers = (["sidebar", "threads"] as const).map((kind) => {
    const queryKey = chatKeys[kind](workspaceId);
    client.setQueryData(queryKey, {});
    const observer = new QueryObserver(client, {
      queryKey,
      staleTime: Number.POSITIVE_INFINITY,
      queryFn: async ({ signal }) => {
        signal.throwIfAborted();
        requests[kind] += 1;
        await Promise.resolve();
        return {};
      },
    });
    return observer.subscribe(() => undefined);
  });
  const root = createRoot(window.document.createElement("div") as never);
  const render = (ids: readonly string[]) =>
    act(() => {
      root.render(
        createElement(
          QueryClientProvider,
          { client },
          ids.map((key) => createElement(ChatSubscription, { key }))
        )
      );
    });
  const focus = () =>
    act(() => {
      window.dispatchEvent(new window.Event("focus"));
    });
  try {
    await render(["main"]);
    await render(["main", "split"]);
    await focus();
    await render([]);
    await focus();
    await render(["back"]);
    await focus();
    expect({ opened, closed, requests }).toEqual({
      opened: 1,
      closed: 0,
      requests: { sidebar: 0, threads: 0 },
    });
  } finally {
    await act(() => root.unmount());
    for (const unsubscribe of observers) {
      unsubscribe();
    }
    client.clear();
    for (const [index, name] of globals.entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
    await window.happyDOM.abort();
  }
});
