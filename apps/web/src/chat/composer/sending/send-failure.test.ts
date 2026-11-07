import { describe, expect, test } from "bun:test";
import {
  failureReason,
  notSentLine,
  type SendFailureStatus,
  SentNotStored,
  sendFailureStatus,
  unconfirmedWrite,
} from "@/chat/composer/sending/send-failure";
import { ApiError } from "@/lib/network/api";

const PATH = "/v1/chat/conversations/chcv_a/messages";

describe("failureReason", () => {
  test.each([
    [
      new ApiError(PATH, 422, {
        _tag: "ChatRejected",
        reason: "You can't post in #announcements.",
      }),
      "You can't post in #announcements",
    ],
    [new ApiError(PATH, 502, null), "Slack didn't respond"],
    [new ApiError(PATH, 0), "Couldn't reach Avazal"],
    [new ApiError(PATH, 404, null), "Something went wrong"],
    [new TypeError("boom"), "Something went wrong"],
    [new TypeError("Failed to fetch"), "Couldn't reach Avazal"],
    [new TypeError("Load failed"), "Couldn't reach Avazal"],
    [
      new TypeError("NetworkError when attempting to fetch resource."),
      "Couldn't reach Avazal",
    ],
  ])("%o reads as %p", (error, expected) => {
    expect(failureReason(error, "Slack")).toBe(expected);
  });

  test("the row sentence ends in one period", () => {
    expect(notSentLine("Slack didn't respond")).toBe(
      "Not sent. Slack didn't respond."
    );
  });
});

const rejected = (
  reason: string,
  extra: { readonly outcome?: string; readonly reconnect?: boolean } = {}
) => new ApiError(PATH, 422, { _tag: "ChatRejected", reason, ...extra });

describe("sendFailureStatus", () => {
  test.each<readonly [unknown, SendFailureStatus["_tag"]]>([
    [rejected("You can't post in #announcements."), "Failed"],
    [rejected("Slack did not respond"), "Failed"],
    [new ApiError(PATH, 404, null), "Failed"],
    [new ApiError(PATH, 401, null), "Failed"],
    [rejected("Stored later", { outcome: "delivered" }), "Unsynced"],
    [
      rejected("Slack did not confirm this", { outcome: "unknown" }),
      "Unconfirmed",
    ],
    [
      rejected("Reconnect Slack to keep going", { reconnect: true }),
      "Reconnect",
    ],
    [new ApiError(PATH, 502, null), "Unconfirmed"],
    [new ApiError(PATH, 500, null), "Unconfirmed"],
    [new ApiError(PATH, 0), "Unconfirmed"],
    [new TypeError("Failed to fetch"), "Unconfirmed"],
    [new SyntaxError("Unexpected end of JSON input"), "Unconfirmed"],
  ])("%o is %p", (error, expected) => {
    expect(sendFailureStatus(error, "Slack")._tag).toBe(expected);
  });

  test("a definite rejection keeps its reason for the row", () => {
    expect(
      sendFailureStatus(rejected("You can't post in #announcements."), "Slack")
    ).toEqual({ _tag: "Failed", reason: "You can't post in #announcements" });
  });

  test("a reconnect keeps the server's reason for the row", () => {
    expect(
      sendFailureStatus(
        rejected("Reconnect Slack to keep going.", { reconnect: true }),
        "Slack"
      )
    ).toEqual({ _tag: "Reconnect", reason: "Reconnect Slack to keep going" });
  });

  test("a known outcome wins over a reconnect hint", () => {
    expect(
      sendFailureStatus(
        rejected("Slack did not confirm this", {
          outcome: "unknown",
          reconnect: true,
        }),
        "Slack"
      )._tag
    ).toBe("Unconfirmed");
  });
});

describe("a message Slack accepted but Avazal hasn't stored", () => {
  test("is delivered and waiting to sync, never shown as not sent", () => {
    expect(sendFailureStatus(new SentNotStored(), "Slack")).toEqual({
      _tag: "Unsynced",
    });
  });
});

describe("unconfirmedWrite", () => {
  test("a write Slack never confirmed is never offered a retry", () => {
    expect([
      unconfirmedWrite(
        new ApiError(PATH, 422, {
          _tag: "ChatRejected",
          reason: "Slack did not confirm this. Check before trying again",
          outcome: "unknown",
        })
      ),
      unconfirmedWrite(
        new ApiError(PATH, 422, {
          _tag: "ChatRejected",
          reason: "You can't post in #announcements.",
        })
      ),
      unconfirmedWrite(new ApiError(PATH, 502, null)),
    ]).toEqual([
      "Slack did not confirm this. Check before trying again",
      null,
      null,
    ]);
  });
});
