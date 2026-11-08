import { describe, expect, test } from "bun:test";
import type { Attachment } from "@avazal/schema/chat/messages/message";
import { shownAttachments } from "@/chat/media/links/link-unfurls";

const unfurl = (url: string, service: string | null): Attachment => ({
  _tag: "Unfurl",
  url,
  title: "Gmail",
  text: "Gmail is email that's intuitive, efficient, and useful.",
  imageUrl: null,
  imageSize: null,
  service,
  serviceIconUrl: null,
});

describe("shownAttachments", () => {
  test("drops previews of links that render as object chips", () => {
    expect(
      shownAttachments([
        unfurl(
          "https://mail.google.com/mail/u/0/#inbox/FMfcgzQbgRmbsZbJPrnwbCdBWZLlQnDt",
          "accounts.google.com"
        ),
        unfurl(
          "https://calendar.google.com/calendar/event?eid=abc123",
          "Google Calendar"
        ),
      ])
    ).toEqual([]);
  });

  test("drops sign-in wall previews of other Google links", () => {
    expect(
      shownAttachments([
        unfurl("https://sites.google.com/view/private", "accounts.google.com"),
      ])
    ).toEqual([]);
  });

  test("keeps ordinary previews", () => {
    const article = unfurl("https://example.com/post", "Example");
    expect(shownAttachments([article])).toEqual([article]);
  });
});
