import { describe, expect, test } from "bun:test";
import { Headers } from "@effect/platform";
import { DateTime, Either, Redacted } from "effect";
import { github, signGithub } from "../../src/intake/schemes/github";
import type { RawDelivery } from "../../src/intake/schemes/scheme";
import {
  activeSecrets,
  rotateSecrets,
} from "../../src/intake/schemes/signing-secrets";
import {
  signStandardWebhook,
  standardWebhooks,
} from "../../src/intake/schemes/standard-webhooks";

const encoder = new TextEncoder();

const delivery = (
  body: string,
  headers: Record<string, string>
): RawDelivery => ({
  body: encoder.encode(body),
  headers: Headers.fromInput(headers),
});

const tampered = (body: string) => `${body.slice(0, -1)}~`;

describe("Standard Webhooks", () => {
  const secret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
  const id = "msg_p5jXN8AQM9LWM0D4loKWxJek";
  const timestamp = "1614265330";
  const body = '{"test": 2432232314}';
  const now = 1_614_265_330_000;
  const signature = "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=";
  const headers = {
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": signature,
  };

  test("the specification's example signature matches", () => {
    expect(
      signStandardWebhook(secret, id, timestamp, encoder.encode(body))
    ).toBe(signature);
    expect(standardWebhooks(delivery(body, headers), [secret], now)).toEqual(
      Either.right({ deliveryKey: id })
    );
  });

  test("any of several offered signatures may match", () => {
    const offered = {
      ...headers,
      "webhook-signature": `v1,bm9wZQ== ${signature}`,
    };
    expect(
      Either.isRight(standardWebhooks(delivery(body, offered), [secret], now))
    ).toBe(true);
  });

  test("tampered, stale, unsigned and wrong-secret deliveries fail", () => {
    const { "webhook-signature": _, ...unsigned } = headers;
    expect([
      standardWebhooks(delivery(tampered(body), headers), [secret], now),
      standardWebhooks(delivery(body, headers), [secret], now + 301_000),
      standardWebhooks(delivery(body, headers), [secret], now - 301_000),
      standardWebhooks(delivery(body, unsigned), [secret], now),
      standardWebhooks(
        delivery(body, headers),
        ["whsec_c2VjcmV0LWJ1dC13cm9uZw=="],
        now
      ),
    ]).toEqual([
      Either.left("signature"),
      Either.left("stale"),
      Either.left("stale"),
      Either.left("unsigned"),
      Either.left("signature"),
    ]);
  });
});

describe("GitHub", () => {
  const secret = "It's a Secret to Everybody";
  const body = "Hello, World!";
  const signature =
    "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";
  const headers = {
    "x-github-delivery": "72d3162e-cc78-11e3-81ab-4c9367dc0958",
    "x-hub-signature-256": signature,
  };

  test("GitHub's documented example signature matches", () => {
    expect(signGithub(secret, encoder.encode(body))).toBe(signature);
    expect(github(delivery(body, headers), [secret], 0)).toEqual(
      Either.right({ deliveryKey: headers["x-github-delivery"] })
    );
  });

  test("tampered, unsigned and wrong-secret deliveries fail", () => {
    expect([
      github(delivery(tampered(body), headers), [secret], 0),
      github(
        delivery(body, { "x-github-delivery": headers["x-github-delivery"] }),
        [secret],
        0
      ),
      github(delivery(body, headers), ["another secret"], 0),
    ]).toEqual([
      Either.left("signature"),
      Either.left("unsigned"),
      Either.left("signature"),
    ]);
  });
});

describe("two-secret rotation", () => {
  const at = (hours: number) =>
    DateTime.unsafeMake(Date.UTC(2026, 11, 4) + hours * 3_600_000);
  const values = (secrets: ReturnType<typeof activeSecrets>) =>
    secrets.map((secret) => Redacted.value(secret.value));
  const old = Redacted.make("old");

  test("the old secret stays valid for 24 hours beside the new one", () => {
    const rotated = rotateSecrets(
      [{ value: old }],
      Redacted.make("new"),
      at(0)
    );
    expect(values(activeSecrets(rotated, at(23)))).toEqual(["new", "old"]);
    expect(values(activeSecrets(rotated, at(24)))).toEqual(["new"]);
  });

  test("rotating again keeps at most two secrets", () => {
    const once = rotateSecrets([{ value: old }], Redacted.make("mid"), at(0));
    const twice = rotateSecrets(once, Redacted.make("new"), at(1));
    expect(values(activeSecrets(twice, at(2)))).toEqual(["new", "mid"]);
  });

  test("a GitHub delivery signed with either live secret verifies", () => {
    const body = encoder.encode("{}");
    const headers = {
      "x-github-delivery": "d",
      "x-hub-signature-256": signGithub("old", body),
    };
    expect(
      Either.isRight(
        github({ body, headers: Headers.fromInput(headers) }, ["new", "old"], 0)
      )
    ).toBe(true);
  });
});
