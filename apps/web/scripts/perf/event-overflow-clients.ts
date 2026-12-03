import { ChatEventPage } from "@avazal/schema/chat/api/events";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import {
  QueryClient,
  type QueryKey,
  QueryObserver,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { chatKeys } from "../../src/chat/data/chat-keys";
import { connectChatEvents } from "../../src/chat/realtime/chat-event-stream";
import type { EventStreamSource } from "../../src/lib/network/event-stream";

const ORIGIN = process.env.BENCH_ORIGIN ?? "http://127.0.0.1:3003";
const CLIENTS = Number(process.env.CLIENTS ?? 8);
const QUIET_MS = Number(process.env.QUIET_MS ?? 2000);
const SHAPE = process.env.SHAPE ?? "reconnect";
const OPEN = 1;
const CLOSED = 2;

const Setup = Schema.parseJson(
  Schema.Struct({
    cookie: Schema.String,
    workspaceId: ChatWorkspaceId,
    conversationIds: Schema.NonEmptyArray(ConversationId),
  })
);
const { cookie, workspaceId, conversationIds } = Schema.decodeUnknownSync(
  Setup
)(process.env.BENCH_SETUP);
const decodePage = Schema.decodeUnknownSync(ChatEventPage);

const requests = new Map<string, number>();
let shed = 0;
let inflight = 0;
let frames = 0;
let active = performance.now();
const touch = () => {
  active = performance.now();
};

const send = (path: string, signal?: AbortSignal) =>
  fetch(`${ORIGIN}${path}`, { headers: { cookie }, signal });

const get = async (label: string, path: string) => {
  requests.set(label, (requests.get(label) ?? 0) + 1);
  inflight += 1;
  touch();
  try {
    const response = await send(path);
    const body = await response.text();
    if (response.status === 503) {
      shed += 1;
    }
    if (response.status !== 200) {
      throw new Error(`${path} responded ${response.status}`);
    }
    return body;
  } finally {
    inflight -= 1;
    touch();
  }
};

const control = async (action: string) => {
  const response = await fetch(`${ORIGIN}/__bench/${action}`, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(`${action} failed: ${response.status}`);
  }
  return response.json();
};

const eventsAfter = (after: number) =>
  `/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: `${after}` })}`;

interface Source extends EventStreamSource {
  readonly fail: () => void;
  readonly listeners: Map<string, (event: MessageEvent) => void>;
  readyState: number;
}

const dispatch = (source: Source, block: string) => {
  const lines = block.split("\n");
  const name = lines
    .find((line) => line.startsWith("event: "))
    ?.slice("event: ".length);
  const data = lines
    .filter((line) => line.startsWith("data: "))
    .map((line) => line.slice("data: ".length))
    .join("\n");
  if (data === "") {
    return;
  }
  frames += 1;
  touch();
  const event = { data } as MessageEvent;
  if (name === undefined) {
    source.onmessage?.(event);
  } else {
    source.listeners.get(name)?.(event);
  }
};

const stream = async (source: Source, signal: AbortSignal) => {
  const response = await send("/v1/chat/events", signal);
  const reader = (response.body as ReadableStream<Uint8Array>)
    .pipeThrough(new TextDecoderStream())
    .getReader();
  source.readyState = OPEN;
  source.onopen?.(new Event("open"));
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      return;
    }
    buffer += value;
    for (let end = buffer.indexOf("\n\n"); end >= 0; ) {
      dispatch(source, buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      end = buffer.indexOf("\n\n");
    }
  }
};

let gate = Promise.resolve();
let release: () => void = () => undefined;
const sources = new Set<Source>();

const create = (): Source => {
  const controller = new AbortController();
  const source: Source = {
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
      sources.delete(source);
      controller.abort();
    },
    fail: () => {
      source.close();
      source.onerror?.(new Event("error"));
    },
  };
  sources.add(source);
  gate.then(() => stream(source, controller.signal)).catch(() => undefined);
  return source;
};

const workspace = `/v1/chat/workspaces/${workspaceId}`;

const connect = (index: number) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Number.POSITIVE_INFINITY,
        gcTime: Number.POSITIVE_INFINITY,
        retry: false,
      },
    },
  });
  const open =
    conversationIds[index % conversationIds.length] ?? conversationIds[0];
  const conversation = `/v1/chat/conversations/${open}`;
  const watched: readonly (readonly [QueryKey, string, string])[] = [
    [
      chatKeys.sidebar(workspaceId),
      "sidebar",
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`,
    ],
    [
      chatKeys.threads(workspaceId, 30),
      "threads",
      `/v1/chat/threads?workspaceId=${workspaceId}&limit=30`,
    ],
    [
      chatKeys.messages(workspaceId, open),
      "messages",
      `${conversation}/messages`,
    ],
    [chatKeys.conversation(workspaceId, open), "conversation", conversation],
    [
      chatKeys.conversationMembers(workspaceId, open),
      "roster",
      `${conversation}/members`,
    ],
    [
      chatKeys.bookmarks(workspaceId, open),
      "bookmarks",
      `${conversation}/bookmarks`,
    ],
    [
      chatKeys.directory(workspaceId, "people"),
      "people",
      `${workspace}/members?query=&limit=1000`,
    ],
    [
      chatKeys.directory(workspaceId, "usergroups"),
      "usergroups",
      `${workspace}/usergroups`,
    ],
  ];
  for (const [queryKey, label, path] of watched) {
    new QueryObserver(queryClient, {
      queryKey,
      queryFn: () => get(label, path).then((body) => body.length),
    }).subscribe(() => undefined);
  }
  connectChatEvents({
    create,
    fetchProfile: () => Promise.reject(new Error("unused")),
    listEvents: (after) =>
      get("events.list", eventsAfter(after)).then((body) =>
        decodePage(JSON.parse(body))
      ),
    queryClient,
    workspaceId,
  });
};

const quiet = async () => {
  while (inflight > 0 || performance.now() - active < QUIET_MS) {
    await Bun.sleep(50);
  }
};

for (let index = 0; index < CLIENTS; index += 1) {
  connect(index);
}
await quiet();
requests.clear();
shed = 0;
frames = 0;
await control("start");
const began = performance.now();
if (SHAPE === "reconnect") {
  gate = new Promise((done) => {
    release = done;
  });
  for (const source of [...sources]) {
    source.fail();
  }
}
await control("resync");
release();
touch();
await quiet();
const wallMs = Math.round(performance.now() - began - QUIET_MS);
const server = await control("stop");
console.log(
  JSON.stringify({
    shape: SHAPE,
    clients: CLIENTS,
    requests: [...requests.values()].reduce((sum, count) => sum + count, 0),
    reads: Object.fromEntries(requests),
    shed,
    frames,
    wallMs,
    ...server,
  })
);
process.exit(0);
