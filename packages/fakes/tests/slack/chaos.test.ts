import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { CHAOS_PROFILES } from "../../src/slack/chaos/profiles";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run } from "./support";

const statusesUnder = (seed: number, calls: number) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* aliceToken;
    yield* fake.setChaos({ ...CHAOS_PROFILES.flaky, seed });
    const statuses: number[] = [];
    for (let index = 0; index < calls; index++) {
      const { status } = yield* call("auth.test", {}, token);
      statuses.push(status);
    }
    return statuses;
  });

const captureWebhook = () => {
  const received: { retry: string | null; id: string }[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const body = (await request.json()) as { readonly event_id: string };
      received.push({
        id: body.event_id,
        retry: request.headers.get("x-slack-retry-num"),
      });
      return new Response("ok");
    },
  });
  return { received, server, url: `http://127.0.0.1:${server.port}` };
};

describe("SlackFake chaos", () => {
  test("a seed replays the same 500 and 502 sequence", async () => {
    const [first, second, other] = await Promise.all(
      [7, 7, 8].map(
        (seed) =>
          new Promise<number[]>((resolve) =>
            run(Effect.map(statusesUnder(seed, 40), resolve))
          )
      )
    );
    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    expect(new Set(first)).toEqual(new Set([200, 500, 502]));
  });

  test("rate limits carry Retry-After, timeouts answer 504 and methods scope faults", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* fake.setChaos({
          rateLimitRate: 1,
          retryAfterSeconds: 3,
          methods: ["conversations.list"],
        });
        const limited = yield* call("conversations.list", {}, token);
        const open = yield* call("auth.test", {}, token);
        yield* fake.setChaos({ timeoutRate: 1, timeoutMs: 20 });
        const timedOut = yield* call("auth.test", {}, token);
        const { stats } = yield* fake.chaos();

        expect([
          limited.status,
          limited.retryAfter,
          limited.body.error,
        ]).toEqual([429, "3", "ratelimited"]);
        expect(open.status).toBe(200);
        expect(timedOut.status).toBe(504);
        expect(stats.timeouts).toBe(1);
      })
    ));

  test("partial pages still reach every message through cursors", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* fake.setChaos(CHAOS_PROFILES["partial-pages"]);
        const sizes: number[] = [];
        let cursor = "";
        do {
          const page = yield* call(
            "conversations.history",
            { channel: "C0GENERAL", limit: "100", cursor },
            token
          );
          sizes.push(page.body.messages.length);
          cursor = page.body.response_metadata?.next_cursor ?? "";
        } while (cursor !== "");

        expect(sizes.every((size) => size <= 3)).toBe(true);
        expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(3);
      })
    ));

  test("tokens are revoked mid-session after the configured call count", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* fake.setChaos({ revokeAfterCalls: 3 });
        const errors: string[] = [];
        for (let index = 0; index < 5; index++) {
          const { body } = yield* call("auth.test", {}, token);
          errors.push(body.error ?? "ok");
        }
        const emitted = yield* fake.emitted();

        expect(errors).toEqual([
          "ok",
          "ok",
          "token_revoked",
          "token_revoked",
          "token_revoked",
        ]);
        expect(emitted.at(-1)?.event.type).toBe("tokens_revoked");
      })
    ));

  test("event chaos drops, retries and replays deliveries deterministically", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const hook = captureWebhook();
        yield* fake.deliverTo(hook.url, "secret");
        yield* aliceToken;
        yield* fake.setChaos({
          seed: 3,
          dropEventRate: 0.2,
          duplicateEventRate: 0.3,
          staleEventRate: 0.2,
        });
        for (let index = 0; index < 30; index++) {
          yield* fake.post({
            channel: "C0GENERAL",
            user: "U0BOB",
            text: `m${index}`,
          });
        }
        const { stats } = yield* fake.chaos();
        hook.server.stop(true);
        const retries = hook.received.filter((entry) => entry.retry === "1");
        const unique = new Set(hook.received.map((entry) => entry.id));

        expect(stats.droppedEvents).toBeGreaterThan(0);
        expect(retries.length).toBe(stats.duplicatedEvents);
        expect(hook.received.length).toBe(
          30 - stats.droppedEvents + stats.duplicatedEvents + stats.staleEvents
        );
        expect(unique.size).toBeLessThan(hook.received.length);
      })
    ));
});

describe("SlackFake workspace generator", () => {
  const generated = (seed: number) =>
    new Promise<readonly string[]>((resolve) =>
      run(
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const workspace = yield* fake.generateWorkspace({
            seed,
            users: 30,
            channels: 25,
            dms: 4,
            messagesPerChannel: 12,
          });
          const conversations = yield* Effect.forEach(
            [...workspace.channels, ...workspace.dms],
            (id) => fake.conversation(id)
          );
          resolve(
            conversations.flatMap((conversation) => [
              `${conversation?.name}:${conversation?.members.has("U0ALICE")}`,
              ...(conversation?.messages ?? []).map(
                (message) =>
                  `${message.ts} ${message.text} ${message.reply_count ?? 0} ${message.reactions?.length ?? 0}`
              ),
            ])
          );
        })
      )
    );

  test("the same seed builds the same workspace", async () => {
    const [first, second, other] = await Promise.all([
      generated(5),
      generated(5),
      generated(6),
    ]);
    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    expect(first.filter((line) => line.endsWith(":true"))).toHaveLength(29);
    expect(first.some((line) => !line.endsWith(" 0 0"))).toBe(true);
  });

  test("generated history pages through the web API", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { channels } = yield* fake.generateWorkspace({
          users: 10,
          channels: 3,
          messagesPerChannel: 50,
        });
        const token = yield* aliceToken;
        const page = yield* call(
          "conversations.history",
          { channel: channels[0] ?? "", limit: "20" },
          token
        );
        expect([
          page.body.ok,
          page.body.messages.length,
          page.body.has_more,
        ]).toEqual([true, 20, true]);
      })
    ));
});
