import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  newOperationId,
  OPERATION_RETENTION_MS,
} from "@avazal/schema/chat/operations/operation-result";
import { Schema } from "effect";
import {
  fetchOperationReceipt,
  operationRequest,
  PENDING_OPERATIONS_KEY,
} from "./operation-request";

const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let values: Map<string, string>;
beforeEach(() => {
  values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});
afterEach(() => {
  if (original) {
    Object.defineProperty(globalThis, "localStorage", original);
  }
});
const pendingIds = (): string[] =>
  Object.values(JSON.parse(values.get(PENDING_OPERATIONS_KEY) ?? "{}"));
const decode = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

test("lost responses reuse the durable request ID across callers; confirmed new intent gets a new ID", async () => {
  const ids: Array<string | null> = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL, init?: RequestInit) => {
        if (url === "/api/auth/get-session" || url === "/v1/health") {
          return Promise.resolve(Response.json({ user: { id: "actor-1" } }));
        }
        ids.push(new Headers(init?.headers).get("x-avazal-operation-id"));
        if (ids.length === 1) {
          return Promise.reject(new TypeError("network lost"));
        }
        return Promise.resolve(Response.json({ id: "S1" }));
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    const call = () =>
      operationRequest(
        "/v1/chat/test",
        "POST",
        { name: "private-canary" },
        decode
      );
    await expect(call()).rejects.toThrow();
    expect(pendingIds().length).toBe(1);
    expect(values.get(PENDING_OPERATIONS_KEY)).not.toContain("private-canary");
    await expect(call()).resolves.toEqual({ id: "S1" });
    expect(ids[0]).toBe(ids[1]);
    expect(pendingIds().length).toBe(0);
    await call();
    expect(ids[2]).not.toBe(ids[1]);
  } finally {
    fetch.mockRestore();
  }
});

test("uncertain and malformed responses retain the receipt; definitive rejection permits correction", async () => {
  const responses = [
    Response.json(
      { _tag: "ChatRejected", reason: "Lost", outcome: "unknown" },
      { status: 422 }
    ),
    Response.json({ unexpected: true }),
    Response.json(
      { _tag: "ChatRejected", reason: "Invalid name" },
      { status: 422 }
    ),
  ];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL) =>
        Promise.resolve(
          url === "/api/auth/get-session"
            ? Response.json({ user: { id: "actor-1" } })
            : (responses.shift() ?? Response.json({}))
        ),
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    const call = () => operationRequest("/v1/chat/test", "POST", {}, decode);
    await expect(call()).rejects.toThrow();
    expect(pendingIds().length).toBe(1);
    const id = pendingIds()[0];
    await expect(call()).rejects.toThrow();
    expect(pendingIds()[0]).toBe(id);
    await expect(call()).rejects.toThrow();
    expect(pendingIds().length).toBe(0);
  } finally {
    fetch.mockRestore();
  }
});

test("late rejected receipt clears the blocked intent and permits a corrected request", async () => {
  let id = "";
  const ids: Array<string | null> = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL, init?: RequestInit) => {
        if (url === "/api/auth/get-session" || url === "/v1/health") {
          return Promise.resolve(Response.json({ user: { id: "actor-1" } }));
        }
        if (String(url).includes("/operations/")) {
          return Promise.resolve(
            Response.json({
              id,
              outcome: { _tag: "Rejected", reason: "Name already exists" },
            })
          );
        }
        ids.push(new Headers(init?.headers).get("x-avazal-operation-id"));
        if (ids.length === 1) {
          return Promise.reject(new TypeError("response lost"));
        }
        return Promise.resolve(Response.json({ id: "created" }));
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    await expect(
      operationRequest("/v1/chat/test", "POST", { name: "duplicate" }, decode)
    ).rejects.toThrow();
    id = pendingIds()[0] ?? "";
    expect(pendingIds()).toEqual([id]);
    const receipt = await fetchOperationReceipt(
      ChatWorkspaceId.make("chws_workspace"),
      id
    );
    expect(receipt.outcome).toEqual({
      _tag: "Rejected",
      reason: "Name already exists",
    });
    expect(pendingIds().length).toBe(0);
    await expect(
      operationRequest("/v1/chat/test", "POST", { name: "corrected" }, decode)
    ).resolves.toEqual({ id: "created" });
    expect(ids[1]).not.toBe(ids[0]);
  } finally {
    fetch.mockRestore();
  }
});

test("a late duplicate response cannot erase the next intent's durable receipt", async () => {
  const replies: Array<{
    id: string | null;
    resolve: (response: Response) => void;
    reject: (error: Error) => void;
  }> = [];
  let twoStarted: () => void = () => undefined;
  let threeStarted: () => void = () => undefined;
  const twoReady = new Promise<void>((resolve) => {
    twoStarted = resolve;
  });
  const threeReady = new Promise<void>((resolve) => {
    threeStarted = resolve;
  });
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL, init?: RequestInit) => {
        if (url === "/api/auth/get-session" || url === "/v1/health") {
          return Promise.resolve(Response.json({ user: { id: "actor-1" } }));
        }
        return new Promise<Response>((resolve, reject) => {
          replies.push({
            id: new Headers(init?.headers).get("x-avazal-operation-id"),
            resolve,
            reject,
          });
          if (replies.length === 2) {
            twoStarted();
          }
          if (replies.length === 3) {
            threeStarted();
          }
        });
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    const call = () => operationRequest("/v1/chat/test", "POST", {}, decode);
    const first = call();
    const duplicate = call();
    await twoReady;
    expect(replies[0]?.id).toBe(replies[1]?.id);
    replies[0]?.resolve(Response.json({ id: "first" }));
    await first;
    const next = call();
    await threeReady;
    expect(replies[2]?.id).not.toBe(replies[0]?.id);
    replies[1]?.resolve(Response.json({ id: "first" }));
    await duplicate;
    expect(pendingIds()).toEqual([replies[2]?.id ?? ""]);
    replies[2]?.reject(new TypeError("response lost"));
    await expect(next).rejects.toThrow();
    expect(pendingIds()).toEqual([replies[2]?.id ?? ""]);
  } finally {
    fetch.mockRestore();
  }
});

const storedIntent = async (path: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify({ actor: "actor-1", path, method: "POST" })
    )
  );
  return Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0")
  ).join("");
};

test("a stored id past retention is replaced; a current stored id is reused", async () => {
  const now = Date.now();
  const expired = newOperationId(now - OPERATION_RETENTION_MS - 1000);
  const current = newOperationId(now - 60_000);
  values.set(
    PENDING_OPERATIONS_KEY,
    JSON.stringify({
      [await storedIntent("/v1/chat/expired")]: expired,
      [await storedIntent("/v1/chat/current")]: current,
      other: newOperationId(now - OPERATION_RETENTION_MS),
    })
  );
  const ids: Array<string | null> = [];
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (url: RequestInfo | URL, init?: RequestInit) => {
        if (url === "/api/auth/get-session" || url === "/v1/health") {
          return Promise.resolve(Response.json({ user: { id: "actor-1" } }));
        }
        ids.push(new Headers(init?.headers).get("x-avazal-operation-id"));
        return Promise.resolve(Response.json({ id: "ok" }));
      },
      { preconnect: globalThis.fetch.preconnect }
    )
  );
  try {
    await operationRequest("/v1/chat/expired", "POST", {}, decode);
    expect(ids[0]).not.toBe(expired);
    expect(pendingIds()).toEqual([current]);
    await operationRequest("/v1/chat/current", "POST", {}, decode);
    expect(ids[1]).toBe(current);
    expect(pendingIds()).toEqual([]);
  } finally {
    fetch.mockRestore();
  }
});
