import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Option } from "effect";
import { catalogue } from "../../scripts/block-catalogue";
import { fromRichTextBlocks } from "../../src/mapping/rich-text/rich-text";
import { toRichTextBlock } from "../../src/mapping/rich-text/to-rich-text-block";
import human from "../fixtures/human-messages.json";

const id = (value: string) => ExternalId.make(value);

const entry = (name: string) => {
  const found = catalogue.find((item) => item.name === name);
  if (found === undefined) {
    throw new Error(`no catalogue entry ${name}`);
  }
  return found;
};

describe("fromRichTextBlocks", () => {
  test("the catalogue rich-text entry", () => {
    expect(fromRichTextBlocks(entry("rich-text").blocks ?? [])).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "Bold ", style: { bold: true } },
              { _tag: "Text", text: "italic ", style: { italic: true } },
              { _tag: "Text", text: "strike ", style: { strike: true } },
              { _tag: "Text", text: "code ", style: { code: true } },
              { _tag: "Link", url: "https://example.com/maple", text: "link" },
              { _tag: "Text", text: " " },
              { _tag: "Emoji", name: "autumn" },
              { _tag: "Text", text: " " },
              { _tag: "Broadcast", range: "here" },
            ],
          },
          {
            _tag: "List",
            style: "bullet",
            indent: 0,
            items: [
              [{ _tag: "Text", text: "List item one" }],
              [{ _tag: "Text", text: "List item two" }],
            ],
          },
          { _tag: "Quote", inlines: [{ _tag: "Text", text: "A quoted line" }] },
          {
            _tag: "Code",
            inlines: [{ _tag: "Text", text: "bun run export --tenant harbor" }],
          },
        ],
      })
    );
  });

  test("mentions, skin tones, dates, nested lists; team elements drop and color becomes a swatch", () => {
    expect(fromRichTextBlocks(human.root.blocks)).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "Shipping " },
              { _tag: "MemberMention", memberId: id("U0000000145") },
              { _tag: "Text", text: " " },
              { _tag: "Emoji", name: "rocket" },
              { _tag: "Text", text: " " },
              { _tag: "Emoji", name: "wave", skinTone: 3 },
              { _tag: "Text", text: " in " },
              {
                _tag: "ConversationMention",
                conversationExternalId: id("C0000000109"),
              },
              { _tag: "Text", text: " for " },
              { _tag: "GroupMention", groupId: id("S0000000151") },
              { _tag: "Text", text: " by " },
              {
                _tag: "Date",
                at: new Date(1_792_972_800_000),
                format: "{date_short}",
                fallback: "Oct 24",
              },
              { _tag: "Color", value: "#2EB67D" },
            ],
          },
          {
            _tag: "List",
            style: "ordered",
            indent: 0,
            items: [[{ _tag: "Text", text: "export" }]],
          },
          {
            _tag: "List",
            style: "ordered",
            indent: 1,
            items: [[{ _tag: "Text", text: "sandbox" }]],
          },
        ],
      })
    );
  });

  test("a Slack Connect custom emoji keeps the image url Slack resolved for it", () => {
    const url = "https://emoji.slack-edge.com/T0PARTNER/bufo-wave/4f2a9c.png";
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "emoji", name: "bufo-wave", display_url: url },
              ],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Emoji", name: "bufo-wave", url }],
          },
        ],
      })
    );
  });

  test("an emoji name carrying the skin tone suffix", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "emoji", name: "wave::skin-tone-2" }],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Emoji", name: "wave", skinTone: 2 }],
          },
        ],
      })
    );
  });

  test("canvas references keep their file id with no text, as Slack sends them", () => {
    const block = {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "text", text: "Plan: " },
            { type: "canvas", file_id: id("F0000000134") },
          ],
        },
      ],
    } as const;
    const content = Option.getOrThrow(fromRichTextBlocks([block]));
    expect(content).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Plan: " },
            { _tag: "Canvas", fileId: id("F0000000134") },
          ],
        },
      ],
    });
    expect(toRichTextBlock(content)).toEqual(block);
  });

  test("a pasted list arrives as list_record and becomes a link to the list", () => {
    const url = "https://example.slack.com/lists/T0000000138/F0000000133";
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "list_record", file_id: "F0000000133", text: url, url },
                { type: "citation", url: "https://x", text: "Source" },
              ],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Link", url },
              { _tag: "Link", url: "https://x", text: "Source" },
            ],
          },
        ],
      })
    );
  });

  test("unknown inline elements keep their text, unknown containers keep their inlines", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "huddle_room", id: "R1", text: "Roadmap" },
                { type: "tag", fallback: "urgent" },
                { type: "citation", url: "https://x" },
              ],
            },
            {
              type: "rich_text_heading",
              elements: [{ type: "text", text: "Heading" }],
            },
            { type: "rich_text_mystery" },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "Roadmap" },
              { _tag: "Text", text: "urgent" },
              { _tag: "Link", url: "https://x" },
            ],
          },
          { _tag: "Section", inlines: [{ _tag: "Text", text: "Heading" }] },
        ],
      })
    );
  });

  test("consecutive sections are one section split by a newline, as Slack draws them", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "if you wanna get it on it " },
                { type: "emoji", name: "eyes" },
              ],
            },
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "link",
                  url: "https://example.com/settings?tab=example",
                },
              ],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "if you wanna get it on it " },
              { _tag: "Emoji", name: "eyes" },
              { _tag: "Text", text: "\n" },
              {
                _tag: "Link",
                url: "https://example.com/settings?tab=example",
              },
            ],
          },
        ],
      })
    );
  });

  test("a section already ending in a newline joins without a blank line", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "first\n" }],
            },
          ],
        },
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "second" }],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "first\n" },
              { _tag: "Text", text: "second" },
            ],
          },
        ],
      })
    );
  });

  test("blank lines at section edges drop, as Slack draws markdown conversions", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "text", text: "Cluster", style: { bold: true } },
                { type: "text", text: "\n\n" },
              ],
            },
            {
              type: "rich_text_list",
              style: "bullet",
              elements: [
                {
                  type: "rich_text_section",
                  elements: [{ type: "text", text: "one" }],
                },
              ],
            },
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "\nThroughput\n" }],
            },
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "\n" }],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Text", text: "Cluster", style: { bold: true } }],
          },
          {
            _tag: "List",
            style: "bullet",
            indent: 0,
            items: [[{ _tag: "Text", text: "one" }]],
          },
          {
            _tag: "Section",
            inlines: [{ _tag: "Text", text: "Throughput" }],
          },
        ],
      })
    );
  });

  test("anything that is not a rich_text block is none", () => {
    expect(fromRichTextBlocks([])).toEqual(Option.none());
    expect(
      fromRichTextBlocks([
        { type: "rich_text", elements: [] },
        { type: "divider" },
      ])
    ).toEqual(Option.none());
    expect(fromRichTextBlocks([{ type: "rich_text", elements: [] }])).toEqual(
      Option.some({ blocks: [] })
    );
  });
});

describe("toRichTextBlock", () => {
  test("writes Slack rich_text elements", () => {
    expect(
      toRichTextBlock({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "Text", text: "hi ", style: { bold: true } },
              { _tag: "MemberMention", memberId: id("U1") },
              { _tag: "Emoji", name: "wave", skinTone: 2 },
            ],
          },
          {
            _tag: "Code",
            inlines: [{ _tag: "Text", text: "x" }],
            language: "ts",
          },
        ],
      })
    ).toEqual({
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "text", text: "hi ", style: { bold: true } },
            { type: "user", user_id: "U1" },
            { type: "emoji", name: "wave", skin_tone: 2 },
          ],
        },
        {
          type: "rich_text_preformatted",
          elements: [{ type: "text", text: "x" }],
          language: "ts",
        },
      ],
    });
  });

  test("round trips every RichText on the boards", () => {
    const contents = chatBoard(
      new Date(1_792_900_000_000)
    ).conversations.flatMap((conversation) =>
      conversation.messages.flatMap((message) => [
        message.content,
        ...message.attachments.flatMap((attachment) =>
          attachment._tag === "Card"
            ? [attachment.text, attachment.pretext].flatMap(
                (value) => value ?? []
              )
            : []
        ),
      ])
    );
    expect(contents.length).toBeGreaterThan(30);
    for (const content of contents) {
      expect(fromRichTextBlocks([toRichTextBlock(content)])).toEqual(
        Option.some(content)
      );
    }
  });
});
