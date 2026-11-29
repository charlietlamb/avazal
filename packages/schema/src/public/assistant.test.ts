import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import {
  OwedMarkInput,
  SettingsUpdateInput,
  TrackingClaimInput,
  TrackingSendInput,
  TrackingStartInput,
} from "./assistant";

const conversationId = "chcv_1";

describe("settings.update payload", () => {
  const decode = Schema.decodeUnknownEither(SettingsUpdateInput);

  test("accepts a narrowed patch", () => {
    expect(Either.isRight(decode({ defaultAgent: "avazal" }))).toBe(true);
    expect(Either.isRight(decode({}))).toBe(true);
  });

  test("accepts the urgent and agent Slack DM switches", () => {
    expect(
      Either.isRight(decode({ notices: { urgent: { slackDm: true } } }))
    ).toBe(true);
    expect(
      Either.isRight(decode({ notices: { agent: { slackDm: false } } }))
    ).toBe(true);
  });

  test("rejects any other notification matrix field", () => {
    expect(
      Either.isLeft(decode({ notices: { agent: { desktop: true } } }))
    ).toBe(true);
    expect(
      Either.isLeft(
        decode({ notices: { urgent: { slackDm: true, inApp: false } } })
      )
    ).toBe(true);
    expect(
      Either.isLeft(decode({ notices: { mention: { slackDm: true } } }))
    ).toBe(true);
    expect(Either.isLeft(decode({ urgentDm: true }))).toBe(true);
  });
});

describe("owed.mark payload", () => {
  const decode = Schema.decodeUnknownEither(OwedMarkInput);

  test("needs until only when snoozing", () => {
    expect(
      Either.isLeft(
        decode({ conversationId, messageId: "1.2", mark: "snoozed" })
      )
    ).toBe(true);
    expect(
      Either.isRight(decode({ conversationId, messageId: "1.2", mark: "done" }))
    ).toBe(true);
  });
});

describe("tracking.claim and tracking.send payloads", () => {
  test("claim signals by default", () => {
    const decoded = Schema.decodeUnknownSync(TrackingClaimInput)({
      conversationId,
      messageId: "1.2",
    });
    expect(decoded.signal).toBe(true);
  });

  test("start needs an agent pick", () => {
    const start = Schema.decodeUnknownEither(TrackingStartInput);
    expect(
      Either.isRight(
        start({ conversationId, messageId: "1.2", agent: "avazal" })
      )
    ).toBe(true);
    expect(Either.isLeft(start({ conversationId, messageId: "1.2" }))).toBe(
      true
    );
  });

  test("send needs a draft id", () => {
    expect(
      Either.isLeft(
        Schema.decodeUnknownEither(TrackingSendInput)({
          conversationId,
          messageId: "1.2",
        })
      )
    ).toBe(true);
  });
});
