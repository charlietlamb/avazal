import { describe, expect, test } from "bun:test";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { linkTags } from "./link-tags";

const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

describe("linkTags", () => {
  test("no links gives no tags", () => {
    expect(linkTags(section({ _tag: "Text", text: "plain words" }))).toEqual(
      []
    );
  });

  test("urls in text and link inlines give a marker and one tag per host", () => {
    expect(
      linkTags(
        section(
          { _tag: "Text", text: "see https://Docs.Acme.com/a and " },
          { _tag: "Link", url: "https://github.com/x", text: "here" },
          { _tag: "Text", text: " http://docs.acme.com/b" }
        )
      )
    ).toEqual(["has:link", "domain:github.com", "domain:docs.acme.com"]);
  });
});
