import { describe, expect, test } from "bun:test";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { isTrivial } from "../src/domain/triggers/trivial";

const said = (text: string) => ({
  attachments: [],
  content: plainRichText(text),
  files: [],
});

describe("isTrivial", () => {
  test.each([
    "ok",
    "Ok!",
    "thanks",
    "Thank you.",
    "+1",
    "👍",
    "🙏🏽",
    "👨‍💻",
    ":tada:",
    "ok :thumbsup:",
    "   ",
  ])("%p says nothing a trigger could act on", (text) => {
    expect(isTrivial(said(text))).toBe(true);
  });

  test.each([
    "deploy failed",
    "ok so the export button is broken again",
    "done",
    "no",
    "thanks, but checkout still fails on retry",
    "🔥 prod is down",
  ])("%p is a real message", (text) => {
    expect(isTrivial(said(text))).toBe(false);
  });

  test("an emoji with a file or an attachment is a real message", () => {
    const file = { ...said("👀"), files: [{}] } as never;
    const card = { ...said(""), attachments: [{}] } as never;
    expect(isTrivial(file)).toBe(false);
    expect(isTrivial(card)).toBe(false);
  });
});
