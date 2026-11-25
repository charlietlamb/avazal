import { expect, spyOn, test } from "bun:test";
import { dehydrate, QueryClient } from "@tanstack/react-query";
import { hydrateQueries } from "@/data/device-cache/persist";
import { isRestoredMessage } from "@/data/device-cache/restored-messages";

const key = ["chat", "workspace", "messages", "conversation"];
const sidebarKey = ["chat", "workspace", "sidebar"];
const setup = async () => {
  const source = new QueryClient();
  source.setQueryData(key, { cursor: "restored" }, { updatedAt: 1 });
  source.setQueryData(sidebarKey, { rows: [] });
  const client = new QueryClient();
  const cache = client.getQueryCache();
  const subscribe = spyOn(cache, "subscribe");
  await hydrateQueries(client, dehydrate(source).queries);
  source.clear();
  const query = cache.find({ queryKey: key, exact: true });
  return { client, cache, query, subscribe };
};

test("only an authoritative successful fetch clears restored message tracking", async () => {
  const { client, cache, query, subscribe } = await setup();
  try {
    expect(isRestoredMessage(query)).toBe(true);
    expect(
      isRestoredMessage(cache.find({ queryKey: sidebarKey, exact: true }))
    ).toBe(false);
    client.setQueryData(key, { cursor: "manual" });
    expect(isRestoredMessage(query)).toBe(true);
    await expect(
      client.fetchQuery({
        queryKey: key,
        retry: false,
        queryFn: () => Promise.reject(new Error("offline")),
      })
    ).rejects.toThrow("offline");
    expect(isRestoredMessage(query)).toBe(true);
    await client.fetchQuery({
      queryKey: key,
      queryFn: () => Promise.resolve({ cursor: "server" }),
    });
    expect(isRestoredMessage(query)).toBe(false);
    expect(cache.hasListeners()).toBe(false);
    expect(subscribe).toHaveBeenCalledTimes(1);
    client.setQueryData(key, { cursor: "later" });
    expect(isRestoredMessage(query)).toBe(false);
  } finally {
    client.clear();
    subscribe.mockRestore();
  }
});

test("query removal clears restored tracking and releases its subscription", async () => {
  const { client, cache, query, subscribe } = await setup();
  try {
    expect(isRestoredMessage(query)).toBe(true);
    expect(cache.hasListeners()).toBe(true);
    client.removeQueries({ queryKey: key });
    expect(isRestoredMessage(query)).toBe(false);
    expect(cache.hasListeners()).toBe(false);
  } finally {
    client.clear();
    subscribe.mockRestore();
  }
});

test("hydration does not mark newer warm memory as restored", async () => {
  const source = new QueryClient();
  source.setQueryData(key, { cursor: "old" }, { updatedAt: 1 });
  const client = new QueryClient();
  client.setQueryData(key, { cursor: "warm" }, { updatedAt: 2 });
  await hydrateQueries(client, dehydrate(source).queries);
  expect(client.getQueryData(key)).toEqual({ cursor: "warm" });
  expect(
    isRestoredMessage(
      client.getQueryCache().find({ queryKey: key, exact: true })
    )
  ).toBe(false);
  source.clear();
  client.clear();
});
