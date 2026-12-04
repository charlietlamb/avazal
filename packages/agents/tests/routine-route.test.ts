import { expect, test } from "bun:test";
import { routineRoute } from "@avazal/harnesses/claude/routine-route";
import { HttpClient } from "@effect/platform";
import { Duration, Effect, Option } from "effect";
import {
  firedRoutines,
  ROUTINE_SESSION,
  ROUTINE_TOKEN,
  routineSecret,
  routineVendor,
} from "./support/routine-fake";

const START = {
  requestId: "arun_routine",
  prompt: "Fix the invite link copy",
  title: "Fix the invite link copy",
  images: [],
  model: null,
  targetId: null,
  captainId: null,
  requester: { name: "Maya", email: "maya@northwind.test" },
  secrets: {},
};

const run = <A, E>(
  effect: Effect.Effect<A, E, HttpClient.HttpClient>,
  vendor = routineVendor()
) =>
  Effect.runPromise(
    Effect.either(Effect.provideService(effect, HttpClient.HttpClient, vendor))
  );

test("a fire returns the session id and URL", async () => {
  const started = await run(
    Effect.flatMap(routineRoute(routineSecret), (client) => client.start(START))
  );
  expect(started).toMatchObject({ _tag: "Right", right: ROUTINE_SESSION });
  const request = firedRoutines.at(-1);
  expect(request?.url).toBe(routineSecret.fireUrl);
  expect(request?.headers).toMatchObject({
    authorization: `Bearer ${ROUTINE_TOKEN}`,
    "anthropic-beta": "experimental-cc-routine-2026-04-01",
  });
});

test("a busy routine reports its retry-after without firing again", async () => {
  const before = firedRoutines.length;
  const busy = await run(
    Effect.flatMap(routineRoute(routineSecret), (client) =>
      client.start(START)
    ),
    routineVendor(
      () =>
        new Response("{}", { status: 429, headers: { "retry-after": "120" } })
    )
  );
  expect(firedRoutines.length - before).toBe(1);
  expect(busy._tag).toBe("Left");
  if (busy._tag === "Left") {
    expect(busy.left.reason).toBe("rate_limited");
    expect(Option.map(busy.left.retryAfter, Duration.toSeconds)).toEqual(
      Option.some(120)
    );
  }
});

test("the probe checks the URL shape and never fires", async () => {
  const before = firedRoutines.length;
  const probe = (fireUrl: string) =>
    run(
      Effect.flatMap(
        routineRoute({ ...routineSecret, fireUrl }),
        (client) => client.probe
      )
    );
  expect(await probe(routineSecret.fireUrl)).toMatchObject({
    _tag: "Right",
    right: { principal: "trig_01test", targets: [] },
  });
  for (const fireUrl of [
    "https://evil.test/v1/claude_code/routines/trig_01test/fire",
    "https://api.anthropic.com/v1/claude_code/routines/trig_01test",
    "http://api.anthropic.com/v1/claude_code/routines/trig_01test/fire",
  ]) {
    expect((await probe(fireUrl))._tag).toBe("Left");
  }
  expect(firedRoutines.length).toBe(before);
});
