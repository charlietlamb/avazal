import { expect, test } from "bun:test";
import { slackAppUrl, slackLinkOut } from "./slack-deep-link";

const TEAM = "T0CB9435L4X";

test("each Slack target opens the desktop app and a hand-off page", () => {
  expect(slackLinkOut(TEAM, { _tag: "Workspace" })).toEqual({
    appUrl: "slack://open?team=T0CB9435L4X",
    webUrl: "https://app.slack.com/client/T0CB9435L4X",
  });
  expect(
    slackLinkOut(TEAM, { _tag: "Conversation", conversationId: "C0CBK6KQR8V" })
  ).toEqual({
    appUrl: "slack://channel?team=T0CB9435L4X&id=C0CBK6KQR8V",
    webUrl:
      "https://slack.com/app_redirect?team=T0CB9435L4X&channel=C0CBK6KQR8V",
  });
  expect(slackLinkOut(TEAM, { _tag: "Canvas", fileId: "F0CBZLT4P43" })).toEqual(
    {
      appUrl: "slack://file?team=T0CB9435L4X&id=F0CBZLT4P43",
      webUrl: "https://app.slack.com/docs/T0CB9435L4X/F0CBZLT4P43",
    }
  );
  expect(slackLinkOut(TEAM, { _tag: "List", fileId: "F0CDU18FCTF" })).toEqual({
    appUrl: "slack://list?team=T0CB9435L4X&id=F0CDU18FCTF",
    webUrl: "https://app.slack.com/lists/T0CB9435L4X/F0CDU18FCTF",
  });
});

test("a message link points at its thread only for replies", () => {
  expect(
    slackLinkOut(TEAM, {
      _tag: "Message",
      conversationId: "C0CBU6N0XKK",
      messageId: "1792905488.423259",
      threadId: "1792905445.196839",
    })
  ).toEqual({
    appUrl:
      "slack://channel?team=T0CB9435L4X&id=C0CBU6N0XKK&message=1792905488.423259&thread_ts=1792905445.196839",
    webUrl:
      "https://app.slack.com/archives/C0CBU6N0XKK/p1792905488423259?thread_ts=1792905445.196839&cid=C0CBU6N0XKK",
  });
  expect(
    slackLinkOut(TEAM, {
      _tag: "Message",
      conversationId: "C0CBK6KQR8V",
      messageId: "1793542507.758379",
      threadId: "1793542507.758379",
    })
  ).toEqual({
    appUrl:
      "slack://channel?team=T0CB9435L4X&id=C0CBK6KQR8V&message=1793542507.758379",
    webUrl: "https://app.slack.com/archives/C0CBK6KQR8V/p1793542507758379",
  });
});

test("Slack web links become slack:// links when they name the team", () => {
  expect(slackAppUrl("slack://channel?team=T1&id=C1")).toBe(
    "slack://channel?team=T1&id=C1"
  );
  expect(slackAppUrl("https://app.slack.com/client/T1/C1")).toBe(
    "slack://channel?team=T1&id=C1"
  );
  expect(slackAppUrl("https://slack.com/app_redirect?team=T1&channel=C1")).toBe(
    "slack://channel?team=T1&id=C1"
  );
  expect(slackAppUrl("https://app.slack.com/docs/T1/F1")).toBe(
    "slack://file?team=T1&id=F1"
  );
  expect(slackAppUrl("https://app.slack.com/lists/T1/F1")).toBe(
    "slack://list?team=T1&id=F1"
  );
  expect(
    slackAppUrl("https://autumnpricing.slack.com/lists/T1/F1?record_id=Rec1")
  ).toBe("slack://list?team=T1&id=F1");
});

test("links without a team or outside Slack have no app link", () => {
  expect(
    slackAppUrl("https://avazal.slack.com/archives/C1/p1720000000123456")
  ).toBeNull();
  expect(slackAppUrl("https://example.com/client/T1/C1")).toBeNull();
  expect(slackAppUrl("javascript:alert(1)")).toBeNull();
  expect(slackAppUrl("not a url")).toBeNull();
});
