import { expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import {
  HttpClient,
  HttpClientError,
  HttpClientResponse,
} from "@effect/platform";
import {
  Cause,
  Duration,
  Effect,
  Exit,
  FastCheck,
  Fiber,
  Layer,
  Option,
  Redacted,
  TestClock,
  TestContext,
} from "effect";
import { SlackConfig } from "../../src/config";
import { Empty } from "../../src/schemas/responses";
import type { SlackMethod } from "../../src/transport/tiers";
import {
  lookupError,
  SlackWire,
  SlackWireLive,
} from "../../src/transport/wire";

type Reply =
  | { readonly kind: "ok" }
  | { readonly kind: "limited"; readonly retryAfter: number | null }
  | { readonly kind: "limited-body" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "stalled" };

const MAX_BUDGET_WAIT_SECONDS = 10;
const RATE_LIMIT_FALLBACK_SECONDS = 30;
const MOST_REQUESTS = 3 * 4;

const responseOf = (reply: Reply) => {
  switch (reply.kind) {
    case "ok":
      return Response.json({ ok: true });
    case "limited":
      return new Response("", {
        status: 429,
        headers:
          reply.retryAfter === null
            ? {}
            : { "retry-after": String(reply.retryAfter) },
      });
    case "limited-body":
      return Response.json({ ok: false, error: "ratelimited" });
    case "unavailable":
      return new Response("busy", { status: 503 });
    default:
      return new Response(new ReadableStream({ start: () => undefined }));
  }
};

const runCall = (
  http: HttpClient.HttpClient,
  method: SlackMethod,
  penalties: number[] = []
) => {
  const wire = SlackWireLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(HttpClient.HttpClient, http),
        Layer.succeed(
          RateBudgets,
          RateBudgets.of({
            reserve: () => Effect.succeed(Duration.zero),
            penalize: (_key, until) =>
              Effect.sync(() => {
                penalties.push(until.getTime());
              }),
          })
        ),
        Layer.succeed(SlackConfig, {
          apiUrl: "http://slack.test/api",
          appId: Option.none(),
          appListed: true,
          canvasRichWrites: true,
          appToken: Option.none(),
          signingSecret: Option.none(),
          socketMode: false,
        })
      )
    )
  );
  return Effect.gen(function* () {
    const fiber = yield* Effect.fork(
      Effect.flatMap(SlackWire, (slack) =>
        slack.call(method, { channel: "C1" }, Empty, {
          token: Redacted.make("fixture-token"),
          teamId: "T1",
        })
      ).pipe(Effect.provide(wire))
    );
    while (Option.isNone(yield* Fiber.poll(fiber))) {
      yield* TestClock.adjust(Duration.seconds(1));
    }
    return yield* Fiber.await(fiber);
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);
};

const callWith = async (replies: readonly Reply[], method: SlackMethod) => {
  const served: Reply[] = [];
  const penalties: number[] = [];
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      const reply = replies[served.length] ?? { kind: "ok" };
      served.push(reply);
      return HttpClientResponse.fromWeb(request, responseOf(reply));
    })
  );
  const exit = await runCall(http, method, penalties);
  return { exit, served, penalties };
};

test("a response whose body stalls times out instead of hanging the call", async () => {
  const { exit, served } = await callWith(
    [{ kind: "stalled" }],
    "chat.postMessage"
  );
  expect(served).toHaveLength(1);
  expect(
    Exit.isFailure(exit) && JSON.stringify(exit.cause).includes("timed out")
  ).toBe(true);
});

test("a stalled read is retried like any transient failure", async () => {
  const { exit, served } = await callWith(
    [{ kind: "stalled" }],
    "conversations.history"
  );
  expect(served.map((reply) => reply.kind)).toEqual(["stalled", "ok"]);
  expect(Exit.isSuccess(exit)).toBe(true);
});

test("an unreachable Slack fails after bounded retries", async () => {
  let attempts = 0;
  const http = HttpClient.make((request) =>
    Effect.suspend(() => {
      attempts += 1;
      return Effect.fail(
        new HttpClientError.RequestError({ request, reason: "Transport" })
      );
    })
  );
  const exit = await runCall(http, "conversations.history");
  expect(attempts).toBe(4);
  expect(Exit.isFailure(exit)).toBe(true);
});

const reply: FastCheck.Arbitrary<Reply> = FastCheck.oneof(
  FastCheck.constant<Reply>({ kind: "ok" }),
  FastCheck.record({
    kind: FastCheck.constant("limited" as const),
    retryAfter: FastCheck.option(FastCheck.integer({ min: 0, max: 120 }), {
      nil: null,
    }),
  }),
  FastCheck.constant<Reply>({ kind: "limited-body" }),
  FastCheck.constant<Reply>({ kind: "unavailable" })
);

const isLimited = (served: Reply) =>
  served.kind === "limited" || served.kind === "limited-body";

const waitOf = (served: Reply) =>
  served.kind === "limited" && served.retryAfter !== null
    ? served.retryAfter
    : RATE_LIMIT_FALLBACK_SECONDS;

test("rate limits are honoured without request storms", async () => {
  await FastCheck.assert(
    FastCheck.asyncProperty(
      FastCheck.array(reply, { maxLength: 16 }),
      async (replies) => {
        const { exit, served, penalties } = await callWith(
          replies,
          "conversations.history"
        );
        expect(served.length).toBeLessThanOrEqual(MOST_REQUESTS);
        expect(penalties).toHaveLength(served.filter(isLimited).length);
        if (Exit.isSuccess(exit)) {
          expect(served.at(-1)?.kind).toBe("ok");
        }
        for (const earlier of served.slice(0, -1).filter(isLimited)) {
          expect(waitOf(earlier)).toBeLessThanOrEqual(MAX_BUDGET_WAIT_SECONDS);
        }
      }
    ),
    { seed: 20_261_129, numRuns: 150 }
  );
});

test("a permanent Slack refusal fails once and is never transient", async () => {
  const expected: Record<string, ReturnType<typeof lookupError>["_tag"]> = {
    not_in_channel: "ProviderNotVisible",
    channel_not_found: "ProviderNotVisible",
    is_archived: "ProviderNotVisible",
    missing_scope: "ProviderNotVisible",
    invalid_auth: "AuthRevoked",
    token_revoked: "AuthRevoked",
    account_inactive: "AuthRevoked",
  };
  for (const [code, tag] of Object.entries(expected)) {
    let attempts = 0;
    const http = HttpClient.make((request) =>
      Effect.sync(() => {
        attempts += 1;
        return HttpClientResponse.fromWeb(
          request,
          Response.json({ ok: false, error: code })
        );
      })
    );
    const exit = await runCall(http, "conversations.members");
    expect(attempts).toBe(1);
    const failure = Exit.isFailure(exit)
      ? Option.getOrUndefined(Cause.failureOption(exit.cause))
      : undefined;
    expect(failure === undefined ? undefined : lookupError(failure)._tag).toBe(
      tag
    );
  }
});
