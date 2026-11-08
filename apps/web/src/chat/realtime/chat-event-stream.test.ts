import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { connectChatEvents } from "@/chat/realtime/chat-event-stream";
import type { EventStreamSource } from "@/lib/network/event-stream";

const workspaceId = ChatWorkspaceId.make("chws_a");
const OPEN = 1;
const CLOSED = 2;

type FakeSource = Omit<EventStreamSource, "readyState"> & {
  listeners: Map<string, (event: MessageEvent) => void>;
  readyState: number;
};

const fakeSource = (): FakeSource => {
  const source: FakeSource = {
    readyState: 0,
    listeners: new Map(),
    addEventListener: (type, listener) => {
      source.listeners.set(type, listener);
    },
    onopen: null,
    onmessage: null,
    onerror: null,
    close: () => {
      source.readyState = CLOSED;
    },
  };
  return source;
};

const message = (data: string) => ({ data }) as MessageEvent;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let invalidated: QueryKey[];
let afters: string[];
let fetchSpy: ReturnType<typeof spyOn>;
let queryClient: QueryClient;
beforeEach(() => {
  invalidated = [];
  afters = [];
  queryClient = new QueryClient();
  spyOn(queryClient, "invalidateQueries").mockImplementation((filters) => {
    invalidated.push(filters?.queryKey ?? []);
    return Promise.resolve();
  });
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL) => {
        afters.push(
          new URL(String(url), "http://x").searchParams.get("after") ?? ""
        );
        return Promise.resolve(
          Response.json({
            events: [
              {
                seq: 7,
                conversationId: "chcv_c",
                event: { _tag: "sidebar.changed", accountId: "chac_me" },
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          })
        );
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
});
afterEach(() => fetchSpy.mockRestore());

const connect = () => {
  const sources: FakeSource[] = [];
  const close = connectChatEvents({
    create: () => {
      const source = fakeSource();
      sources.push(source);
      return source;
    },
    queryClient,
    workspaceId,
  });
  return { close, source: () => sources.at(-1) as FakeSource };
};

test("a hint for this workspace catches up from the cursor and invalidates stale keys", async () => {
  const { close, source } = connect();
  source().onmessage?.(message(JSON.stringify({ workspaceId, seq: 150 })));
  await settle();
  source().onmessage?.(message(JSON.stringify({ workspaceId, seq: 160 })));
  await settle();
  source().onmessage?.(
    message(JSON.stringify({ workspaceId: "chws_other", seq: 170 }))
  );
  await settle();
  expect(afters).toEqual(["50", "150"]);
  expect(invalidated).toEqual([
    chatKeys.sidebar(workspaceId),
    chatKeys.sidebar(workspaceId),
  ]);
  close();
});

test("only a reopened stream refreshes the workspace; resync refreshes all chat", () => {
  const { close, source } = connect();
  const first = source();
  first.readyState = OPEN;
  first.onopen?.(new Event("open"));
  expect(invalidated).toEqual([]);
  first.onopen?.(new Event("open"));
  expect(invalidated).toEqual([chatKeys.workspace(workspaceId)]);
  first.listeners.get("resync")?.(message("{}"));
  expect(invalidated.at(-1)).toEqual(chatKeys.all);
  expect([...first.listeners.keys()].sort()).toEqual([
    "agent-status",
    "canvas",
    "presence",
    "resync",
    "typing",
  ]);
  close();
  expect(first.readyState).toBe(CLOSED);
});
