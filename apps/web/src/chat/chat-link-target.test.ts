import { expect, test } from "bun:test";
import { chatLinkTarget } from "./chat-link-target";

test("provider classification requires a trusted destination and retains message targets", () => {
  expect(
    chatLinkTarget("https://avazal.slack.com/archives/C1/p1720000000123456")
      ?.provider
  ).toBe("slack");
  const app =
    "https://app.avazal.com/chat?conversation=chcv_c0design&message=1720000000.123456";
  expect(chatLinkTarget(app)).toMatchObject({
    provider: "avazal",
    search: { message: "1720000000.123456" },
  });
  for (const raw of [
    app.replace("app.avazal.com", "app.avazal.com.evil.test"),
    app.replace("https:", "javascript:"),
    app.replace("https://", "https://user:password@"),
    "https://app.avazal.com/chat",
  ]) {
    expect(chatLinkTarget(raw)).toBeNull();
  }
});
