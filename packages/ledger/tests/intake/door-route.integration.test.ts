import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { HttpApp, HttpRouter } from "@effect/platform";
import { Effect, Logger } from "effect";
import type { Door } from "../../src/intake/door";
import { DOOR_PATH, doorRoute } from "../../src/intake/door-route";
import {
  genericSource,
  intakeLayer,
  nowMillis,
  signed,
} from "../support/test-intake";
import { setSourceEnabled } from "../support/test-store";

const DELIVERY_ID = /^dlv_/;
const ORG = `org_door_http_${Date.now().toString(36)}`;

it.live(intakeLayer)("raw door over HTTP", (test) => {
  test.effect(
    "answers 202 with a delivery id, 401 unsigned and the same 404 for unknown or malformed ids",
    () =>
      Effect.gen(function* () {
        const source = yield* genericSource(ORG);
        const handler = HttpApp.toWebHandlerRuntime(
          yield* Effect.runtime<Door>()
        )(HttpRouter.empty.pipe(HttpRouter.post(DOOR_PATH, doorRoute)));
        const delivery = signed({ a: 1 }, "msg_http", yield* nowMillis);
        const post = (path: string, headers: HeadersInit) =>
          Effect.promise(async () => {
            const response = await handler(
              new Request(`http://ledger.test${path}`, {
                method: "POST",
                body: delivery.body,
                headers,
              })
            );
            const text = await response.text();
            return [response.status, text && JSON.parse(text)] as const;
          });
        const [accepted, unsigned, unknown, ...malformed] = yield* Effect.all([
          post(`/webhooks/in/${source}`, delivery.headers),
          post(`/webhooks/in/${source}`, {}),
          post("/webhooks/in/src_nope", delivery.headers),
          post(`/webhooks/in/${source}%00`, delivery.headers),
          post("/webhooks/in/SRC_NOPE", delivery.headers),
          post(`/webhooks/in/src_${"a".repeat(95)}`, delivery.headers),
        ]);
        expect(accepted).toEqual([
          202,
          { deliveryId: expect.stringMatching(DELIVERY_ID) },
        ]);
        expect(unsigned).toEqual([
          401,
          expect.objectContaining({ reason: "unsigned" }),
        ]);
        expect(unknown[0]).toBe(404);
        expect(malformed).toEqual([unknown, unknown, unknown]);
      })
  );

  test.effect("logs refused and dropped deliveries with the reason", () =>
    Effect.gen(function* () {
      const source = yield* genericSource(`${ORG}_logs`);
      yield* setSourceEnabled(`${ORG}_logs`, source, false);
      const logs: Record<string, unknown>[] = [];
      const handler = HttpApp.toWebHandlerRuntime(
        yield* Effect.runtime<Door>().pipe(
          Effect.provide(
            Logger.add(
              Logger.make(({ message, annotations }) => {
                logs.push({
                  message: [message].flat().join(" "),
                  ...Object.fromEntries(annotations),
                });
              })
            )
          )
        )
      )(HttpRouter.empty.pipe(HttpRouter.post(DOOR_PATH, doorRoute)));
      const delivery = signed({ a: 1 }, "msg_logs", yield* nowMillis);
      const post = (headers: HeadersInit) =>
        Effect.promise(() =>
          handler(
            new Request(`http://ledger.test/webhooks/in/${source}`, {
              method: "POST",
              body: delivery.body,
              headers,
            })
          )
        );
      yield* post({});
      yield* post(delivery.headers);
      expect(logs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message: "Delivery refused",
            reason: "SignatureRejected: unsigned",
            sourceId: source,
          }),
          expect.objectContaining({
            message: "Delivery dropped",
            reason: "source_disabled",
            sourceId: source,
          }),
        ])
      );
    })
  );
});
