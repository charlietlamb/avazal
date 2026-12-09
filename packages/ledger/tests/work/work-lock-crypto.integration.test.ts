import { expect } from "bun:test";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import { it } from "@avazal/testing/effect-test";
import { Deferred, Effect, Fiber, Layer } from "effect";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { EventStoreLive } from "../../src/store/event-store-live";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import { withStore } from "../support/test-store";
import { derive, idOf, item, pr, stamp, ticket } from "./work-support";

interface ColdKey {
  readonly loaded: Deferred.Deferred<void>;
  readonly loading: Deferred.Deferred<void>;
}

let cold: ColdKey | undefined;

const coldOnce = <A, E, R>(open: Effect.Effect<A, E, R>) =>
  Effect.suspend(() => {
    const key = cold;
    if (key === undefined) {
      return open;
    }
    return Deferred.succeed(key.loading, undefined).pipe(
      Effect.zipRight(Deferred.await(key.loaded)),
      Effect.tap(() => {
        cold = undefined;
      }),
      Effect.zipRight(open)
    );
  });

const ColdCipher = Layer.effect(
  Cipher,
  Effect.map(Cipher, (cipher) =>
    Cipher.of({
      ...cipher,
      open: (aad, sealed) => coldOnce(cipher.open(aad, sealed)),
      openAll: (values) => coldOnce(cipher.openAll(values)),
    })
  )
);

const layer = withStore(
  Layer.mergeAll(
    EventStoreLive,
    LinkStoreLive,
    WorkDeriverLive.pipe(
      Layer.provide(LinkModelLive),
      Layer.provide(ColdCipher)
    )
  )
);

it.live(layer)("work derivation and the org lock", (test) => {
  test.effect(
    "an append for the same org is not held behind a derivation loading a key",
    () =>
      Effect.gen(function* () {
        const org = "org_work_cold_key";
        yield* stamp(org, ticket(1), { state: "in_progress" });
        const key: ColdKey = {
          loading: yield* Deferred.make<void>(),
          loaded: yield* Deferred.make<void>(),
        };
        cold = key;
        const deriving = yield* Effect.fork(derive(org, 0));
        yield* Deferred.await(key.loading);
        const appended = yield* stamp(org, pr(1), { state: "open" }).pipe(
          Effect.timeout("3 seconds"),
          Effect.either,
          Effect.ensuring(Deferred.succeed(key.loaded, undefined))
        );
        yield* Fiber.join(deriving);
        expect(appended._tag).toBe("Right");
        expect((yield* item(org, idOf(org, ticket(1))))?.state).toBe("open");
      })
  );
});
