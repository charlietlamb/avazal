import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { ExternalId } from "../../../src/chat/ids";
import {
  EMPTY_RICH_TEXT,
  isBlankRichText,
  mentionTargets,
  plainRichText,
  plainText,
  RichText,
  textSection,
} from "../../../src/chat/messages/rich-text";

const throughJson = (value: RichText) =>
  Schema.decodeUnknownSync(RichText)(
    JSON.parse(JSON.stringify(Schema.encodeSync(RichText)(value)))
  );

const every = Schema.decodeUnknownSync(RichText)({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "Bold ", style: { bold: true } },
        { _tag: "Text", text: "code ", style: { code: true } },
        { _tag: "Link", url: "https://useautumn.com", text: "link" },
        { _tag: "Text", text: " " },
        { _tag: "Emoji", name: "wave", skinTone: 3 },
        { _tag: "Text", text: " " },
        { _tag: "MemberMention", memberId: "U0MAYA" },
        { _tag: "ConversationMention", conversationExternalId: "C0DESIGN" },
        { _tag: "GroupMention", groupId: "S0ENG" },
        { _tag: "Broadcast", range: "here" },
        {
          _tag: "Date",
          at: "2026-10-24T09:00:00.000Z",
          format: "{date_short}",
          fallback: "Oct 24",
        },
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
      language: "sh",
    },
  ],
});

test("rich text survives an encode, JSON and decode round trip", () => {
  expect(throughJson(every)).toEqual(every);
});

test("plain text flattens blocks line by line for search", () => {
  expect(plainText(every)).toBe(
    [
      "Bold code link :wave: @hereOct 24",
      "List item one\nList item two",
      "A quoted line",
      "bun run export --tenant harbor",
    ].join("\n")
  );
});

test("mention targets name members, groups and broadcasts once each", () => {
  const twice = {
    blocks: [...every.blocks, ...every.blocks],
  } satisfies RichText;
  expect(mentionTargets(twice)).toEqual(["U0MAYA", "group:S0ENG", "here"]);
});

test("an unknown inline and an out-of-range skin tone are rejected", () => {
  const decode = Schema.decodeUnknownEither(RichText);
  expect(
    Either.isLeft(
      decode({ blocks: [{ _tag: "Section", inlines: [{ _tag: "Canvas" }] }] })
    )
  ).toBe(true);
  expect(
    Either.isLeft(
      decode({
        blocks: [
          {
            _tag: "Section",
            inlines: [{ _tag: "Emoji", name: "wave", skinTone: 9 }],
          },
        ],
      })
    )
  ).toBe(true);
});

test("plain strings become one text section, and blank input stays empty", () => {
  expect(plainRichText("")).toEqual(EMPTY_RICH_TEXT);
  expect(plainRichText("hi")).toEqual({
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "hi" }] }],
  });
  expect(textSection("")).toEqual({
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "" }] }],
  });
});

const section = (text: string) => ({
  _tag: "Section" as const,
  inlines: [{ _tag: "Text" as const, text }],
});

describe("isBlankRichText", () => {
  test("no blocks and whitespace-only text are blank", () => {
    expect([
      isBlankRichText({ blocks: [] }),
      isBlankRichText({
        blocks: [section("  \n "), { _tag: "Quote", inlines: [] }],
      }),
      isBlankRichText({
        blocks: [{ _tag: "List", style: "bullet", indent: 0, items: [[], []] }],
      }),
    ]).toEqual([true, true, true]);
  });

  test("visible text, mentions and emoji are content", () => {
    expect([
      isBlankRichText({ blocks: [section(" "), section("hi")] }),
      isBlankRichText({
        blocks: [
          {
            _tag: "Section",
            inlines: [
              { _tag: "MemberMention", memberId: ExternalId.make("U1") },
            ],
          },
        ],
      }),
      isBlankRichText({
        blocks: [
          {
            _tag: "List",
            style: "ordered",
            indent: 0,
            items: [[{ _tag: "Emoji", name: "tada" }]],
          },
        ],
      }),
    ]).toEqual([false, false, false]);
  });
});
