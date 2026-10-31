import { describe, expect, test } from "bun:test";
import {
  Clock,
  Deferred,
  Duration,
  Effect,
  Fiber,
  TestClock,
  TestContext,
} from "effect";
import { SlackPacer, SlackPriority, slackPacerLayer } from "./pacer";

const runPaced = <A>(effect: Effect.Effect<A, never, SlackPacer>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(
        slackPacerLayer({
          interval: Duration.seconds(1),
          jitter: Duration.zero,
        })
      ),
      Effect.provide(TestContext.TestContext)
    )
  );

describe("slack pacer", () => {
  test("runs one request per team at a time, one per second", async () => {
    const result = await runPaced(
      Effect.gen(function* () {
        const pacer = yield* SlackPacer;
        const started: { team: string; at: number }[] = [];
        let inFlight = 0;
        let maxInFlight = 0;
        const request = (team: string) =>
          pacer.paced(
            team,
            Effect.gen(function* () {
              inFlight += 1;
              maxInFlight = Math.max(maxInFlight, inFlight);
              started.push({ team, at: yield* Clock.currentTimeMillis });
              yield* Effect.sleep(Duration.millis(200));
              inFlight -= 1;
            })
          );
        const fiber = yield* Effect.fork(
          Effect.all(
            [
              request("T1"),
              request("T1"),
              request("T1"),
              request("T1"),
              request("T2"),
            ],
            { concurrency: "unbounded" }
          )
        );
        yield* TestClock.adjust(Duration.seconds(10));
        yield* Fiber.join(fiber);
        return {
          t1: started.filter((s) => s.team === "T1").map((s) => s.at),
          t2: started.filter((s) => s.team === "T2").map((s) => s.at),
          maxInFlight,
        };
      })
    );
    expect(result).toEqual({
      t1: [0, 1000, 2000, 3000],
      t2: [0],
      maxInFlight: 2,
    });
  });

  test("urgent requests jump ahead of queued background requests", async () => {
    const order = await runPaced(
      Effect.gen(function* () {
        const pacer = yield* SlackPacer;
        const ran: string[] = [];
        const holding = yield* Deferred.make<void>();
        const request = (name: string, priority: number) =>
          pacer
            .paced(
              "T1",
              Effect.sync(() => {
                ran.push(name);
              })
            )
            .pipe(Effect.provideService(SlackPriority, priority));
        const holder = yield* Effect.fork(
          pacer.paced("T1", Deferred.await(holding))
        );
        yield* TestClock.adjust(Duration.millis(1));
        const background = yield* Effect.fork(request("background", 10));
        yield* TestClock.adjust(Duration.millis(1));
        const urgent = yield* Effect.fork(request("urgent", 0));
        yield* TestClock.adjust(Duration.millis(1));
        yield* Deferred.succeed(holding, undefined);
        yield* TestClock.adjust(Duration.seconds(5));
        yield* Fiber.join(holder);
        yield* Fiber.join(background);
        yield* Fiber.join(urgent);
        return ran;
      })
    );
    expect(order).toEqual(["urgent", "background"]);
  });

  test("a rate limit holds every call to the team until the cooldown ends", async () => {
    const at = await runPaced(
      Effect.gen(function* () {
        const pacer = yield* SlackPacer;
        yield* pacer.coolDown("T1", 30_000);
        const fiber = yield* Effect.fork(
          Effect.zipRight(pacer.ready("T1"), Clock.currentTimeMillis)
        );
        yield* TestClock.adjust(Duration.minutes(1));
        return yield* Fiber.join(fiber);
      })
    );
    expect(at).toBe(30_000);
  });
});
