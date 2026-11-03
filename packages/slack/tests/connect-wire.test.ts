import { expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import { FetchHttpClient } from "@effect/platform";
import { Duration, Effect, Either, Layer, Option, Redacted } from "effect";
import { SlackConfig } from "../src/config";
import { Empty } from "../src/schemas/responses";
import { SlackWire, SlackWireLive } from "../src/wire";

test("Connect decline uses documented GET without credentials in URL and never retries ambiguity", async () => {
  const requests: { method: string; url: string }[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      requests.push({ method: request.method, url: request.url });
      return new Response("unavailable", { status: 503 });
    },
  });
  const live = SlackWireLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        FetchHttpClient.layer,
        Layer.succeed(SlackConfig, {
          apiUrl: `http://127.0.0.1:${server.port}`,
          appId: Option.none(),
          appListed: true,
          canvasRichWrites: true,
          appToken: Option.none(),
          botToken: Option.none(),
          signingSecret: Option.none(),
          socketMode: false,
        }),
        Layer.succeed(RateBudgets, {
          reserve: () => Effect.succeed(Duration.zero),
          penalize: () => Effect.void,
        })
      )
    )
  );
  try {
    const result = await Effect.runPromise(
      Effect.flatMap(SlackWire, (wire) =>
        Effect.either(
          wire.call(
            "conversations.declineSharedInvite",
            { invite_id: "I1", target_team: "T2" },
            Empty,
            { token: Redacted.make("fixture-private-token"), teamId: "T1" }
          )
        )
      ).pipe(Effect.provide(live))
    );
    expect(Either.isLeft(result) && result.left._tag).toBe("OutcomeUnknown");
    expect(requests).toHaveLength(1);
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toContain("invite_id=I1");
    expect(requests[0]?.url).not.toContain("fixture-private-token");
  } finally {
    server.stop(true);
  }
});
