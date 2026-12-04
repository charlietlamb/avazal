import { expect, test } from "bun:test";
import { isValidSignature, signBody } from "../src/webhooks/slack-v0";

const SECRET = "8f742231b10e8888abcd99yyyzzz85a5";
const BODY =
  "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c";
const NOW = 1_531_420_618_000;
const TIMESTAMP = "1531420618";

test("Slack's documented example signature matches", () => {
  expect(signBody(SECRET, TIMESTAMP, BODY)).toBe(
    "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503"
  );
});

test("a fresh, untampered request verifies", () => {
  const signature = signBody(SECRET, TIMESTAMP, BODY);
  expect(
    isValidSignature(
      SECRET,
      { rawBody: BODY, signature, timestamp: TIMESTAMP },
      NOW
    )
  ).toBe(true);
});

test("tampered, stale, unsigned and wrong-secret requests fail", () => {
  const signature = signBody(SECRET, TIMESTAMP, BODY);
  expect([
    isValidSignature(
      SECRET,
      { rawBody: `${BODY}&x=1`, signature, timestamp: TIMESTAMP },
      NOW
    ),
    isValidSignature(
      SECRET,
      { rawBody: BODY, signature, timestamp: TIMESTAMP },
      NOW + 301_000
    ),
    isValidSignature(
      SECRET,
      { rawBody: BODY, signature: undefined, timestamp: TIMESTAMP },
      NOW
    ),
    isValidSignature(
      "another-secret",
      { rawBody: BODY, signature, timestamp: TIMESTAMP },
      NOW
    ),
  ]).toEqual([false, false, false, false]);
});
