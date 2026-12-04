import { describe, expect, test } from "bun:test";
import { isValidSignature, signBody } from "@avazal/crypto/webhooks/slack-v0";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import {
  ConfigProvider,
  Effect,
  FastCheck as fc,
  Layer,
  Option,
  Redacted,
} from "effect";
import { SlackConfig, SlackConfigLive } from "../../src/config";

const SECRET = "fuzz-signing-secret";
const NOW = 1_764_000_000_000;
const SECONDS = NOW / 1000;
const MAX_SKEW = 300;
const RUNS = 500;

const body = fc.oneof(
  fc.string({ unit: "grapheme", maxLength: 200 }),
  fc.string({ unit: "binary", maxLength: 200 }),
  fc.constant(""),
  fc.constant(`{"type":"event_callback","text":"${"é🚀".repeat(1100)}"}`),
  fc.constant(
    new URLSearchParams({
      payload: `{"text":"${"x".repeat(2500)}"}`,
    }).toString()
  )
);

const stamp = (seconds: number) => String(Math.trunc(seconds));

const signed = (rawBody: string, seconds = SECONDS) => ({
  rawBody,
  timestamp: stamp(seconds),
  signature: signBody(SECRET, stamp(seconds), rawBody),
});

const accepts = (request: {
  rawBody: string;
  signature: string | undefined;
  timestamp: string | undefined;
}) => isValidSignature(SECRET, request, NOW);

describe("slack signature: mutations of a validly signed request", () => {
  test(
    "SR-06: the untouched request is accepted, whatever its body",
    () => {
      assertProperty(
        fc.property(body, (rawBody) => {
          expect(accepts(signed(rawBody))).toBe(true);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test(
    "SR-06: a timestamp more than five minutes old or ahead is rejected even when correctly signed, and one within five minutes is accepted",
    () => {
      assertProperty(
        fc.property(
          body,
          fc.integer({ min: MAX_SKEW + 1, max: 10_000_000 }),
          fc.integer({ min: -MAX_SKEW, max: MAX_SKEW }),
          fc.boolean(),
          (rawBody, tooFar, near, future) => {
            expect(
              accepts(signed(rawBody, SECONDS + (future ? tooFar : -tooFar)))
            ).toBe(false);
            expect(accepts(signed(rawBody, SECONDS + near))).toBe(true);
          }
        ),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test("SR-06: the skew boundary is exactly three hundred seconds", () => {
    expect(accepts(signed("{}", SECONDS - MAX_SKEW))).toBe(true);
    expect(accepts(signed("{}", SECONDS + MAX_SKEW))).toBe(true);
    expect(accepts(signed("{}", SECONDS - MAX_SKEW - 1))).toBe(false);
    expect(accepts(signed("{}", SECONDS + MAX_SKEW + 1))).toBe(false);
  });

  test(
    "SR-06: a valid signature over a different body is rejected",
    () => {
      assertProperty(
        fc.property(body, body, (original, other) => {
          fc.pre(original !== other);
          const request = signed(original);
          expect(accepts({ ...request, rawBody: other })).toBe(false);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test(
    "SR-06: a signature made with another secret is rejected",
    () => {
      assertProperty(
        fc.property(body, fc.string({ maxLength: 40 }), (rawBody, secret) => {
          fc.pre(secret !== SECRET);
          const request = signed(rawBody);
          expect(
            accepts({
              ...request,
              signature: signBody(secret, request.timestamp, rawBody),
            })
          ).toBe(false);
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test(
    "SR-06: v0 prefix tampering, case changes, padding, truncation and extension of the signature are rejected",
    () => {
      assertProperty(
        fc.property(body, (rawBody) => {
          const { signature, ...rest } = signed(rawBody);
          const hex = signature.slice(3);
          const tampered = [
            hex,
            `v1=${hex}`,
            `V0=${hex}`,
            `v0:${hex}`,
            `v0=${hex.toUpperCase()}`,
            `v0=${hex.slice(0, -1)}`,
            `v0=${hex}0`,
            `v0=${hex.slice(1)}${hex[0]}`,
            ` ${signature}`,
            `${signature} `,
            `${signature}\n`,
            `v0=v0=${hex}`,
            "v0=",
            "v0",
            "",
          ];
          for (const forged of tampered) {
            expect(accepts({ ...rest, signature: forged })).toBe(false);
          }
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test(
    "SR-06: a timestamp rewritten to another spelling of the same instant, or to a non-integer, is rejected",
    () => {
      assertProperty(
        fc.property(body, (rawBody) => {
          const { timestamp, ...rest } = signed(rawBody);
          const spellings = [
            `0${timestamp}`,
            `+${timestamp}`,
            ` ${timestamp}`,
            `${timestamp} `,
            `${timestamp}.0`,
            `${timestamp}e0`,
            `0x${Number(timestamp).toString(16)}`,
            `${Number(timestamp) / 1000}e3`,
            "",
            "NaN",
            "Infinity",
            "-1",
            "1.5",
            "abc",
          ];
          for (const forged of spellings) {
            expect(accepts({ ...rest, timestamp: forged })).toBe(false);
          }
        }),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );

  test("SR-06: missing, empty and undefined headers are rejected", () => {
    const request = signed('{"type":"event_callback"}');
    expect(accepts({ ...request, signature: undefined })).toBe(false);
    expect(accepts({ ...request, timestamp: undefined })).toBe(false);
    expect(
      accepts({
        rawBody: request.rawBody,
        signature: undefined,
        timestamp: undefined,
      })
    ).toBe(false);
    expect(accepts({ ...request, signature: "" })).toBe(false);
    expect(accepts({ ...request, timestamp: "" })).toBe(false);
  });

  test("SR-06: an empty body is accepted only with its own signature", () => {
    const request = signed("");
    expect(accepts(request)).toBe(true);
    expect(accepts({ ...request, rawBody: " " })).toBe(false);
    expect(accepts({ ...signed("{}"), rawBody: "" })).toBe(false);
  });

  test(
    "SR-06: a signature replayed against another timestamp is rejected",
    () => {
      assertProperty(
        fc.property(
          body,
          fc.integer({ min: -MAX_SKEW, max: MAX_SKEW }),
          (rawBody, shift) => {
            fc.pre(shift !== 0);
            const request = signed(rawBody);
            expect(
              accepts({ ...request, timestamp: stamp(SECONDS + shift) })
            ).toBe(false);
          }
        ),
        { runs: RUNS }
      );
    },
    propertyTimeout(2, RUNS)
  );
});

describe("slack signature: configuration", () => {
  const configured = (value: string) =>
    Effect.runPromise(
      Effect.map(SlackConfig, ({ signingSecret }) => signingSecret).pipe(
        Effect.provide(
          SlackConfigLive.pipe(
            Layer.provide(
              Layer.setConfigProvider(
                ConfigProvider.fromMap(
                  new Map([["SLACK_SIGNING_SECRET", value]])
                )
              )
            )
          )
        )
      )
    );

  test("SR-06: an empty or blank signing secret is no secret, so nothing can be signed with it", async () => {
    expect(await configured("")).toEqual(Option.none());
    expect(await configured("   ")).toEqual(Option.none());
    const real = await configured(SECRET);
    expect(Option.map(real, Redacted.value)).toEqual(Option.some(SECRET));
  });
});
