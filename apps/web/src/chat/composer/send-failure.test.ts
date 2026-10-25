import { describe, expect, test } from "bun:test";
import { failureReason, notSentLine } from "@/chat/composer/send-failure";
import { MailRequestError } from "@/mail/mail-api";

const PATH = "/v1/chat/conversations/chcv_a/messages";

describe("failureReason", () => {
  test.each([
    [
      new MailRequestError(PATH, 422, {
        _tag: "ChatRejected",
        reason: "You can't post in #announcements.",
      }),
      "You can't post in #announcements",
    ],
    [new MailRequestError(PATH, 502, null), "Slack didn't respond"],
    [new MailRequestError(PATH, 0), "Couldn't reach Avazal"],
    [new MailRequestError(PATH, 404, null), "Something went wrong"],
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
