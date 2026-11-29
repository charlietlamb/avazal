import { describe, expect, test } from "bun:test";
import { Effect, Exit, Logger, LogLevel } from "effect";
import fc from "fast-check";
import { decodeSlackDelivery } from "../../src/provider/slack-provider";
import {
  callbackOf,
  FUZZ_SEED,
  mutatedEvent,
  weirdValue,
} from "./delivery-arbitraries";

const decode = (rawBody: string) => {
  const exit = Effect.runSyncExit(
    decodeSlackDelivery(rawBody).pipe(Logger.withMinimumLogLevel(LogLevel.None))
  );
  if (Exit.isFailure(exit)) {
    throw new Error(String(exit.cause));
  }
  return exit.value;
};

const invalidDates = (value: unknown): number => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 1 : 0;
  }
  return value !== null && typeof value === "object"
    ? Object.values(value).reduce<number>(
        (total, child) => total + invalidDates(child),
        0
      )
    : 0;
};

const PARAMETERS = { seed: FUZZ_SEED, numRuns: 600 };

describe("Slack delivery fuzzing", () => {
  test("arbitrary bodies decode without defects", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string({ unit: "binary" }),
          fc.jsonValue().map((value) => JSON.stringify(value)),
          weirdValue.map((event) => JSON.stringify(callbackOf(event)))
        ),
        (rawBody) => {
          expect(decode(rawBody).deliveryId.length).toBeGreaterThan(0);
        }
      ),
      PARAMETERS
    );
  });

  test("mutated real events decode to changes with valid dates", () => {
    fc.assert(
      fc.property(mutatedEvent, (event) => {
        const delivery = decode(JSON.stringify(callbackOf(event)));
        expect(invalidDates(delivery.changes)).toBe(0);
      }),
      PARAMETERS
    );
  });

  test.each([
    ["__proto__"],
    ["constructor"],
    ["toString"],
  ])("an event typed %s is ignored", (type) => {
    expect(decode(JSON.stringify(callbackOf({ type })))).toMatchObject({
      changes: [],
      followUps: [],
    });
  });

  test("a message subtyped constructor stays a system message", () => {
    const delivery = decode(
      JSON.stringify(
        callbackOf({
          type: "message",
          subtype: "constructor",
          channel: "C1",
          user: "U1",
          ts: "1792910000.000100",
          text: "x",
        })
      )
    );
    expect(delivery.changes).toContainEqual(
      expect.objectContaining({
        message: expect.objectContaining({
          kind: "system",
          system: { _tag: "unknown", subtype: "constructor" },
        }),
      })
    );
  });

  test.each([
    [
      "an out of range message ts",
      {
        type: "message",
        channel: "C1",
        user: "U1",
        ts: "99999999999999999999.999999",
        text: "x",
      },
    ],
    [
      "an out of range event ts",
      {
        type: "group_left",
        channel: "C1",
        actor_id: "U1",
        event_ts: "99999999999999999999.999999",
      },
    ],
    [
      "an out of range created time",
      {
        type: "channel_created",
        channel: { id: "C1", name: "x", created: 1e308, is_channel: true },
        event_ts: "1792910019.000100",
      },
    ],
    [
      "an out of range snooze end",
      {
        type: "dnd_updated",
        user: "U1",
        dnd_status: {
          dnd_enabled: true,
          snooze_enabled: true,
          snooze_endtime: Number.MAX_SAFE_INTEGER,
        },
        event_ts: "1792910047.000100",
      },
    ],
  ])("%s is dropped instead of producing an invalid date", (_, event) => {
    expect(decode(JSON.stringify(callbackOf(event))).changes).toEqual([]);
  });
});
