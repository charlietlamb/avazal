import { describe, expect, test } from "bun:test";
import type { OAuthSecret } from "@avazal/schema/agents/connections/secret";
import {
  Clock,
  Duration,
  Effect,
  Redacted,
  Ref,
  TestClock,
  TestContext,
} from "effect";
import { refreshingToken } from "../src/connections/oauth-token";
import { harnessError } from "../src/harness/harness-error";

const LIFETIME = Duration.minutes(10);

const secretAt = (now: number, generation: number): OAuthSecret => ({
  _tag: "OAuth",
  accessToken: Redacted.make(`access_${generation}`),
  refreshToken: Redacted.make(`refresh_${generation}`),
  expiresAt: new Date(now + Duration.toMillis(LIFETIME)),
  clientId: "client",
});

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

const counted = Effect.gen(function* () {
  const renewals = yield* Ref.make(0);
  const token = yield* refreshingToken(secretAt(0, 0), () =>
    Effect.gen(function* () {
      yield* Effect.sleep("10 millis");
      const generation = yield* Ref.updateAndGet(renewals, (n) => n + 1);
      return secretAt(yield* Clock.currentTimeMillis, generation);
    })
  );
  const value = Effect.map(token, Redacted.value);
  return { renewals, value };
});

describe("refreshing token", () => {
  test("keeps the issued token until a minute before it expires", () =>
    run(
      Effect.gen(function* () {
        const { renewals, value } = yield* counted;
        expect(yield* value).toBe("access_0");
        yield* TestClock.adjust(Duration.minutes(8));
        expect(yield* value).toBe("access_0");
        expect(yield* Ref.get(renewals)).toBe(0);
        yield* TestClock.adjust(Duration.seconds(61));
        const renewed = yield* Effect.fork(value);
        yield* TestClock.adjust("10 millis");
        expect(yield* renewed.await).toMatchObject({ value: "access_1" });
        expect(yield* Ref.get(renewals)).toBe(1);
      })
    ));

  test("shares one refresh between concurrent callers", () =>
    run(
      Effect.gen(function* () {
        const { renewals, value } = yield* counted;
        yield* TestClock.adjust(Duration.minutes(10));
        const callers = yield* Effect.fork(
          Effect.all([value, value, value, value], { concurrency: "unbounded" })
        );
        yield* TestClock.adjust("10 millis");
        expect(yield* callers.await).toMatchObject({
          value: ["access_1", "access_1", "access_1", "access_1"],
        });
        expect(yield* Ref.get(renewals)).toBe(1);
      })
    ));

  test("keeps the old secret when a refresh fails", () =>
    run(
      Effect.gen(function* () {
        const attempts = yield* Ref.make(0);
        const token = yield* refreshingToken(secretAt(0, 0), () =>
          Effect.zipRight(
            Ref.update(attempts, (n) => n + 1),
            Effect.fail(harnessError("unauthorized", "revoked"))
          )
        );
        yield* TestClock.adjust(Duration.minutes(10));
        const error = yield* Effect.flip(token);
        expect(error.reason).toBe("unauthorized");
        yield* Effect.flip(token);
        expect(yield* Ref.get(attempts)).toBe(2);
      })
    ));
});
