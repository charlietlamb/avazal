import { afterEach, expect, test } from "bun:test";
import {
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import { optimisticMutation } from "@/data/mutate";

const key = ["chat", "workspace", "messages", "conversation"];
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const dispose of cleanup.splice(0)) {
    dispose();
  }
});

const setup = (queryKey = key, active = true) => {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  client.setQueryData(queryKey, "old");
  const reads: ReturnType<typeof deferred<string>>[] = [];
  let aborted = 0;
  const observer = new QueryObserver(client, {
    queryKey,
    queryFn: ({ signal }) => {
      signal.addEventListener("abort", () => aborted++);
      const read = deferred<string>();
      reads.push(read);
      return read.promise;
    },
  });
  const stop = active ? observer.subscribe(() => undefined) : () => undefined;
  cleanup.push(() => {
    stop();
    client.clear();
  });
  return { client, reads, observer, stop, aborted: () => aborted };
};

test("coalesces a burst and awaits the authoritative trailing read without cancellation", async () => {
  const { client, reads, aborted } = setup();
  let settled = false;
  const first = invalidateChat(client, key).then(() => {
    settled = true;
  });
  await tick();
  const remote = invalidateChat(client, key);
  const settlement = invalidateChat(client, key);
  expect(reads).toHaveLength(1);
  reads[0]?.resolve("before write");
  await tick();
  expect(reads).toHaveLength(2);
  expect(settled).toBe(false);
  reads[1]?.resolve("committed");
  await Promise.all([first, remote, settlement]);
  expect(reads).toHaveLength(2);
  expect(aborted()).toBe(0);
  expect(client.getQueryData(key)).toBe("committed");
  expect(client.getQueryState(key)?.isInvalidated).toBe(false);
});

test("an external read predating the first invalidation cannot remain fresh", async () => {
  const { client, reads, observer, aborted } = setup();
  const external = observer.refetch();
  let settled = false;
  const refresh = invalidateChat(client, key).then(() => {
    settled = true;
  });
  await tick();
  expect(reads).toHaveLength(1);
  reads[0]?.resolve("old");
  await external;
  await tick();
  expect(reads).toHaveLength(2);
  expect(settled).toBe(false);
  reads[1]?.resolve("committed");
  await refresh;
  expect(client.getQueryData(key)).toBe("committed");
  expect(aborted()).toBe(0);
});

test("an event during the trailing read retains another refresh", async () => {
  const { client, reads } = setup();
  const first = invalidateChat(client, key);
  await tick();
  const second = invalidateChat(client, key);
  reads[0]?.resolve("first");
  await tick();
  const remote = invalidateChat(client, key);
  reads[1]?.resolve("second");
  await tick();
  expect(reads).toHaveLength(3);
  reads[2]?.resolve("latest remote update");
  await Promise.all([first, second, remote]);
  expect(client.getQueryData(key)).toBe("latest remote update");
});

test("inactive queries become stale without fetching, including after unmount", async () => {
  const inactive = setup(key, false);
  await invalidateChat(inactive.client, key);
  expect(inactive.reads).toHaveLength(0);
  expect(inactive.client.getQueryState(key)?.isInvalidated).toBe(true);
  const active = setup();
  const refresh = invalidateChat(active.client, key);
  await tick();
  const trailing = invalidateChat(active.client, key);
  active.stop();
  await Promise.all([refresh, trailing]);
  expect(active.reads).toHaveLength(1);
  expect(active.client.getQueryState(key)?.isInvalidated).toBe(true);
});

test.each([
  false,
  true,
])("settlement reconciles without SSE, failed=%s", async (failed) => {
  const { client, reads } = setup();
  const mutation = new MutationObserver(
    client,
    optimisticMutation(client, {
      run: () =>
        failed ? Promise.reject(new Error("offline")) : Promise.resolve(),
      scope: () => [key],
      patch: () => client.setQueryData(key, "optimistic"),
      settle: () => invalidateChat(client, key),
    })
  );
  const pending = mutation.mutate(undefined).catch(() => undefined);
  await tick();
  expect(reads).toHaveLength(1);
  reads[0]?.resolve(failed ? "old" : "committed");
  await pending;
  expect(client.getQueryData(key)).toBe(failed ? "old" : "committed");
});

test("an inactive external read is left stale after it finishes without another fetch", async () => {
  const { client, reads } = setup(key, false);
  const external = client.fetchQuery({
    queryKey: key,
    queryFn: () => {
      const read = deferred<string>();
      reads.push(read);
      return read.promise;
    },
    staleTime: 0,
  });
  const refresh = invalidateChat(client, key);
  await tick();
  reads[0]?.resolve("old");
  await Promise.all([external, refresh]);
  expect(reads).toHaveLength(1);
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

test("prefix matches coalesce independently across keys and clients", async () => {
  const a = setup();
  const b = setup();
  const otherKey = ["chat", "workspace", "messages", "other"];
  a.client.setQueryData(otherKey, "cached");
  const other = new QueryObserver(a.client, {
    queryKey: otherKey,
    queryFn: () => Promise.resolve("other"),
    staleTime: Number.POSITIVE_INFINITY,
  });
  cleanup.push(other.subscribe(() => undefined));
  const pending = [
    invalidateChat(a.client, ["chat"]),
    invalidateChat(a.client, key),
    invalidateChat(b.client, key),
  ];
  await tick();
  expect(a.reads).toHaveLength(1);
  expect(b.reads).toHaveLength(1);
  a.reads[0]?.resolve("a");
  b.reads[0]?.resolve("b");
  await Promise.all(pending);
  expect(a.reads).toHaveLength(1);
  expect(a.client.getQueryData(otherKey)).toBe("other");
  expect(b.client.getQueryData(key)).toBe("b");
});
