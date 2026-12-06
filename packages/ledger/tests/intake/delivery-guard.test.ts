import { expect, test } from "bun:test";
import { HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";
import { makeDeliveryGuard } from "../../src/intake/delivery-guard";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";

const readWith = (headers: Record<string, string>, body: string) =>
  Effect.flatMap(makeDeliveryGuard, (guard) => guard.read).pipe(
    Effect.provideService(
      HttpServerRequest.HttpServerRequest,
      HttpServerRequest.fromWeb(
        new Request("https://ledger.test/webhooks/slack/events", {
          method: "POST",
          headers,
          body,
        })
      )
    ),
    Effect.provide(IntakeLimitsLive),
    Effect.either,
    Effect.runPromise
  );

test("a declared length over the limit is refused before the body is read", async () => {
  const refused = await readWith({ "content-length": "99999999" }, "{}");
  expect(refused._tag === "Left" && refused.left._tag).toBe("DeliveryTooLarge");
});

test("a body with no declared length is refused once it passes the limit", async () => {
  const refused = await readWith({}, "x".repeat(2 * 1024 * 1024));
  expect(refused._tag === "Left" && refused.left._tag).toBe("DeliveryTooLarge");
});

test("a body within the limit is read with its headers", async () => {
  const read = await readWith({ "x-github-event": "ping" }, '{"zen":"x"}');
  expect(read._tag === "Right" && read.right.headers["x-github-event"]).toBe(
    "ping"
  );
  expect(read._tag === "Right" && read.right.body.byteLength).toBe(11);
});
