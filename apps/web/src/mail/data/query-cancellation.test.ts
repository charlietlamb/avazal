import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { request } from "@/lib/network/api";
import { threadQuery } from "@/mail/data/mail-queries";

const fetchSpy = spyOn(globalThis, "fetch");
afterEach(() => fetchSpy.mockReset());
afterAll(() => fetchSpy.mockRestore());

test("an unused reader request is aborted by its query observer", async () => {
  let started: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  let signal: AbortSignal | null | undefined;
  fetchSpy.mockImplementation(
    Object.assign(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        signal = init?.signal;
        started();
        return new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal?.reason), {
            once: true,
          });
        });
      },
      { preconnect: fetch.preconnect }
    )
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const observer = new QueryObserver(client, threadQuery("cancel-me"));
  const unsubscribe = observer.subscribe(() => undefined);
  await ready;
  unsubscribe();
  expect(signal?.aborted).toBe(true);
  expect(
    client.getQueryState(threadQuery("cancel-me").queryKey)?.fetchStatus
  ).toBe("idle");
  client.clear();
});

test("read deadlines still apply when a caller supplies cancellation", async () => {
  const deadline = new AbortController();
  const timeout = spyOn(AbortSignal, "timeout").mockReturnValue(
    deadline.signal
  );
  const caller = new AbortController();
  fetchSpy.mockImplementation(
    Object.assign(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(init.signal?.reason),
            { once: true }
          );
        }),
      { preconnect: fetch.preconnect }
    )
  );
  try {
    const pending = request("/v1/example", { signal: caller.signal });
    deadline.abort(new DOMException("Timed out", "TimeoutError"));
    expect(timeout).toHaveBeenCalledWith(30_000);
    await expect(pending).rejects.toMatchObject({ name: "TimeoutError" });
    expect(caller.signal.aborted).toBe(false);
  } finally {
    timeout.mockRestore();
  }
});
