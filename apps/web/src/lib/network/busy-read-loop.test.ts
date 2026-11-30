import { afterEach, expect, jest, test } from "bun:test";
import { ApiError, request } from "@/lib/network/api";
import { makeQueryClient } from "@/lib/network/make-query-client";
import { readRecovery } from "@/lib/network/read-recovery";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
  jest.useRealTimers();
});

const BUSY = {
  _tag: "ChatRejected",
  reason: "Slack is busy. Try again in 60s",
  retryAfterSeconds: 60,
};

const legacyBusy = () => Response.json(BUSY, { status: 422 });

const slackBusy = () =>
  Response.json(BUSY, { status: 429, headers: { "retry-after": "60" } });

const serve = (answer: () => Response) => {
  const hits = { count: 0 };
  globalThis.fetch = (() => {
    hits.count++;
    return Promise.resolve(answer());
  }) as unknown as typeof fetch;
  return hits;
};

const settle = async () => {
  for (let step = 0; step < 50; step++) {
    await Promise.resolve();
  }
};

const hitsWhileRefetchingEverySecond = async (
  path: string,
  answer: () => Response
) => {
  jest.useFakeTimers();
  const hits = serve(answer);
  const client = makeQueryClient({
    rules: [],
    toasts: { appError: () => undefined, present: () => undefined },
  });
  for (let tick = 0; tick < 1200; tick++) {
    if (tick % 10 === 0) {
      for (const key of ["pane", "prefetch"]) {
        client
          .prefetchQuery({
            queryKey: [path, key],
            queryFn: () => request(path),
            meta: { inlineErrors: true },
          })
          .catch(() => undefined);
      }
    }
    jest.advanceTimersByTime(100);
    await settle();
  }
  client.clear();
  return hits.count;
};

test("two callers refetching a busy Slack read every second for two minutes each reach the server once per Retry-After window", async () => {
  expect(
    await hitsWhileRefetchingEverySecond(
      "/v1/chat/conversations/chcv_1/members",
      slackBusy
    )
  ).toBe(4);
});

test("an older server's 422 busy rejection is held just as long", async () => {
  expect(
    await hitsWhileRefetchingEverySecond(
      "/v1/chat/conversations/chcv_2/members",
      legacyBusy
    )
  ).toBe(4);
});

test("a busy read fails at once with its countdown and repeats are answered locally", async () => {
  const hits = serve(slackBusy);
  const path = "/v1/chat/conversations/chcv_3/pins";
  const failures = await Promise.all(
    [0, 1, 2].map(() => request(path).catch((error: unknown) => error))
  );
  const again = await request(path).catch((error: unknown) => error);
  expect(hits.count).toBe(3);
  expect(again).toBeInstanceOf(ApiError);
  expect(readRecovery(again)).toEqual({
    kind: "rate-limited",
    cooldownMs: 60_000,
  });
  expect(failures.every((error) => error instanceof ApiError)).toBe(true);
  expect(serve(slackBusy).count).toBe(0);
});

test("writes are never held back by a busy read", async () => {
  const path = "/v1/chat/conversations/chcv_4/pins";
  serve(slackBusy);
  await request(path).catch(() => undefined);
  const hits = serve(() => Response.json({ ok: true }));
  await request(path, { method: "POST", body: "{}" });
  expect(hits.count).toBe(1);
});
