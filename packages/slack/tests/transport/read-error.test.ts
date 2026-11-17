import { expect, test } from "bun:test";
import {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Duration } from "effect";
import { readError, SlackApiError } from "../../src/transport/wire";

test("conversation-level permanent refusals keep their reason", () => {
  for (const error of [
    "channel_not_found",
    "not_in_channel",
    "access_denied",
  ]) {
    const result = readError(
      new SlackApiError({ method: "conversations.history", error })
    );
    expect(result._tag).toBe("ConversationRefused");
    expect("reason" in result && result.reason).toBe(
      `slack conversations.history ${error}`
    );
  }
});

test("other Slack API read errors remain transient", () => {
  for (const error of [
    "missing_scope",
    "unknown_error",
    "undecodable_response",
  ]) {
    expect(
      readError(new SlackApiError({ method: "conversations.history", error }))
    ).toEqual(
      new Transient({ reason: `slack conversations.history ${error}` })
    );
  }
});

test("auth, rate limits and transient failures are unchanged", () => {
  for (const error of [
    new AuthRevoked(),
    new RateLimited({ retryAfter: Duration.seconds(1) }),
    new Transient({ reason: "network" }),
  ]) {
    expect(readError(error)).toBe(error);
  }
});
