import { describe, expect, test } from "bun:test";
import { chatConnectToast } from "@/errors/connect-copy";

describe("chat connect toast", () => {
  test("a refused Slack consent asks to allow access and offers a retry", () => {
    expect(chatConnectToast("access_denied", "Slack")).toEqual({
      id: "chat-connect:access_denied",
      title: "Slack access wasn't granted",
      description: "Allow access when Slack asks to connect your workspace.",
      details: null,
      action: "retry",
    });
  });

  test("a Slack account linked elsewhere has no retry", () => {
    expect(
      chatConnectToast("account_already_linked_to_different_user", "Slack")
    ).toEqual({
      id: "chat-connect:account_already_linked_to_different_user",
      title: "This Slack account belongs to another Avazal account",
      description:
        "Sign in with that account, or connect a different Slack account.",
      details: null,
      action: null,
    });
  });

  test("an unknown code never mentions Gmail", () => {
    expect(chatConnectToast("state_mismatch", "Slack")).toEqual({
      id: "chat-connect:state_mismatch",
      title: "Slack couldn't be connected",
      description: "Try connecting again.",
      details: null,
      action: "retry",
    });
  });
});
