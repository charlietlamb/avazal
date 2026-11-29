import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  type Inline,
  RichText,
  type RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { FastCheck as fc, Option, Schema } from "effect";
import { fallbackText } from "../../src/mapping/mrkdwn/fallback-text";
import { mrkdwnToRichText } from "../../src/mapping/mrkdwn/mrkdwn";
import { fromRichTextBlocks } from "../../src/mapping/rich-text/rich-text";
import { toRichTextBlock } from "../../src/mapping/rich-text/to-rich-text-block";

const SEED = 20_261_129;
const runs = (numRuns: number) => ({ seed: SEED, numRuns });
const encode = Schema.encodeSync(RichText);
const BROADCAST_RANGES = ["here", "channel", "everyone"] as const;

const MRKDWN_PIECES = [
  "*",
  "_",
  "~",
  "`",
  "```",
  "<",
  ">",
  "|",
  "&amp;",
  "&lt;",
  "&gt;",
  "&",
  ":",
  "tada",
  ":+1:",
  "::skin-tone-3:",
  "\n",
  "> ",
  "&gt; ",
  "• ",
  "◦ ",
  "1. ",
  "12) ",
  "    ",
  "\t",
  "a",
  "word",
  " ",
  "<@U1>",
  "<@nope>",
  "<#C1|general>",
  "<!here>",
  "<!subteam^S1|@eng>",
  "<!date^1700000000^{date}|x>",
  "<!date^99999999999999999^{date}>",
  "<!date^1e400^{date}>",
  "<https://x.co|*bold*>",
  "<mailto:a@b.co>",
  "é",
  "😀",
  "​",
];

const mrkdwn = fc.oneof(
  fc
    .array(fc.constantFrom(...MRKDWN_PIECES), { maxLength: 80 })
    .map((pieces) => pieces.join("")),
  fc.string({ unit: "binary", maxLength: 200 })
);

const id = fc.stringMatching(/^[CUWS][A-Z0-9]{1,8}$/).map(ExternalId.make);
const word = fc.stringMatching(/^[a-z0-9 &<>.é😀*_~`:]{1,12}$/u);
const style = fc.option(
  fc
    .subarray(["bold", "italic", "strike", "underline", "code"] as const, {
      minLength: 1,
    })
    .map((keys) => Object.fromEntries(keys.map((key) => [key, true]))),
  { nil: undefined }
);
const withStyle = <T extends object>(
  value: T,
  styled: Record<string, boolean> | undefined
) => (styled === undefined ? value : { ...value, style: styled });

const textInline = fc
  .tuple(word, style)
  .map(([text, styled]): Inline => withStyle({ _tag: "Text", text }, styled));
const linkInline = fc
  .tuple(fc.webUrl(), fc.option(word, { nil: undefined }), style)
  .map(
    ([url, text, styled]): Inline =>
      withStyle(
        text === undefined
          ? { _tag: "Link" as const, url }
          : { _tag: "Link" as const, url, text },
        styled
      )
  );
const inline: fc.Arbitrary<Inline> = fc.oneof(
  textInline,
  linkInline,
  id.map((memberId): Inline => ({ _tag: "MemberMention", memberId })),
  id.map(
    (conversationExternalId): Inline => ({
      _tag: "ConversationMention",
      conversationExternalId,
    })
  ),
  id.map((groupId): Inline => ({ _tag: "GroupMention", groupId })),
  id.map((fileId): Inline => ({ _tag: "Canvas", fileId })),
  fc
    .constantFrom(...BROADCAST_RANGES)
    .map((range): Inline => ({ _tag: "Broadcast", range })),
  fc
    .tuple(
      fc.stringMatching(/^[a-z0-9_+-]{1,10}$/),
      fc.option(fc.integer({ min: 2, max: 6 }), { nil: undefined })
    )
    .map(
      ([name, skinTone]): Inline =>
        skinTone === undefined
          ? { _tag: "Emoji", name }
          : { _tag: "Emoji", name, skinTone }
    ),
  fc.tuple(fc.integer({ min: 0, max: 4_102_444_800 }), word).map(
    ([seconds, fallback]): Inline => ({
      _tag: "Date",
      at: new Date(seconds * 1000),
      format: "{date_short}",
      fallback,
    })
  ),
  fc
    .stringMatching(/^#[0-9a-f]{6}$/)
    .map((value): Inline => ({ _tag: "Color", value }))
);
const inlines = fc.array(inline, { minLength: 1, maxLength: 6 });

const block: fc.Arbitrary<RichTextBlock> = fc.oneof(
  inlines.map((items): RichTextBlock => ({ _tag: "Section", inlines: items })),
  inlines.map((items): RichTextBlock => ({ _tag: "Quote", inlines: items })),
  fc
    .tuple(
      fc.constantFrom(...(["bullet", "ordered"] as const)),
      fc.integer({ min: 0, max: 6 }),
      fc.option(fc.integer({ min: 1, max: 99 }), { nil: undefined }),
      fc.array(inlines, { minLength: 1, maxLength: 4 })
    )
    .map(
      ([listStyle, indent, offset, items]): RichTextBlock => ({
        _tag: "List",
        style: listStyle,
        indent,
        items,
        ...(offset === undefined ? {} : { offset }),
      })
    ),
  fc
    .array(fc.oneof(textInline, linkInline), { minLength: 1, maxLength: 4 })
    .map((items) =>
      items.filter(
        (item): item is Extract<Inline, { _tag: "Text" | "Link" }> =>
          item._tag === "Text" || item._tag === "Link"
      )
    )
    .map((items): RichTextBlock => ({ _tag: "Code", inlines: items }))
);

const noAdjacentSections = (blocks: readonly RichTextBlock[]) =>
  blocks.every(
    (current, index) =>
      current._tag !== "Section" || blocks[index - 1]?._tag !== "Section"
  );
const richText = fc
  .array(block, { maxLength: 6 })
  .filter(noAdjacentSections)
  .map((blocks): RichText => ({ blocks }));

const throughSlack = (content: RichText) =>
  Option.getOrThrow(fromRichTextBlocks([toRichTextBlock(content)]));

const slackValue = fc.oneof(
  fc.string({ maxLength: 8 }),
  fc.double(),
  fc.constantFrom(1e20, -1e20, Number.NaN, Number.POSITIVE_INFINITY, 0, 1.5),
  fc.boolean(),
  fc.constant(null)
);
const slackInline = fc.record(
  {
    type: fc.constantFrom(
      "text",
      "link",
      "user",
      "usergroup",
      "channel",
      "broadcast",
      "emoji",
      "date",
      "color",
      "canvas",
      "mystery"
    ),
    text: slackValue,
    url: slackValue,
    user_id: slackValue,
    range: fc.constantFrom("here", "channel", "nope"),
    name: slackValue,
    skin_tone: slackValue,
    timestamp: slackValue,
    format: slackValue,
    fallback: slackValue,
    value: slackValue,
    style: fc.dictionary(
      fc.constantFrom("bold", "italic", "code", "x"),
      slackValue
    ),
  },
  { requiredKeys: ["type"] }
);
const slackElement = fc.record(
  {
    type: fc.constantFrom(
      "rich_text_section",
      "rich_text_list",
      "rich_text_quote",
      "rich_text_preformatted",
      "mystery"
    ),
    style: fc.constantFrom("bullet", "ordered", "nope"),
    indent: slackValue,
    offset: slackValue,
    language: slackValue,
    elements: fc.array(
      fc.oneof(
        slackInline,
        fc.record({
          type: fc.constant("rich_text_section"),
          elements: fc.array(slackInline, { maxLength: 4 }),
        })
      ),
      { maxLength: 6 }
    ),
  },
  { requiredKeys: ["type"] }
);
const slackBlocks = fc.oneof(
  fc.array(
    fc.record({
      type: fc.constant("rich_text"),
      elements: fc.array(slackElement, { maxLength: 5 }),
    }),
    { maxLength: 3 }
  ),
  fc.array(fc.anything(), { maxLength: 4 })
);

const PATHOLOGICAL: Readonly<Record<string, string>> = {
  "unclosed angles": "<".repeat(100_000),
  "unclosed backticks": "` a ".repeat(25_000),
  "unclosed stars": "*a ".repeat(33_333),
  "mixed markers": "*_~a ".repeat(20_000),
  "nested markers": `${"*_~".repeat(16_666)}x${"~_*".repeat(16_666)}`,
  "quote runs": "> a\n".repeat(25_000),
  "alternating lists": "• a\n1. b\n".repeat(11_111),
  "bullet run": "• a\n".repeat(25_000),
  fences: "```a".repeat(25_000),
  "many emoji": ":a: ".repeat(25_000),
};
const LINEAR_BUDGET_MS = 500;
const PLAIN_TEXT = /^[a-z][a-z0-9 &<>.,é😀]{0,40}$/u;

describe("mrkdwnToRichText properties", () => {
  test("never throws and always yields encodable rich text", () => {
    fc.assert(
      fc.property(mrkdwn, (source) => {
        encode(mrkdwnToRichText(source));
      }),
      runs(3000)
    );
  });

  test("plain text survives fallbackText and back, escaping included", () => {
    const plain = fc.stringMatching(PLAIN_TEXT).map((text) => text.trimEnd());
    fc.assert(
      fc.property(plain, (text) => {
        const content: RichText = {
          blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
        };
        expect(mrkdwnToRichText(fallbackText(content))).toEqual(content);
      }),
      runs(1000)
    );
  });

  test.each(
    Object.entries(PATHOLOGICAL)
  )("parses %s in linear time", (_, source) => {
    const start = performance.now();
    mrkdwnToRichText(source);
    expect(performance.now() - start).toBeLessThan(LINEAR_BUDGET_MS);
  });

  test("an out-of-range date token falls back to its text", () => {
    expect(mrkdwnToRichText("<!date^99999999999999999^{date}>")).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: "!date^99999999999999999^{date}" }],
        },
      ],
    });
  });
});

describe("rich_text round trip properties", () => {
  test("domain rich text survives a Slack rich_text round trip", () => {
    fc.assert(
      fc.property(richText, (content) => {
        expect(throughSlack(content)).toEqual(content);
      }),
      runs(1000)
    );
  });

  test("never throws on arbitrary Slack blocks and yields encodable rich text", () => {
    fc.assert(
      fc.property(slackBlocks, (blocks) => {
        Option.map(fromRichTextBlocks(blocks), encode);
      }),
      runs(3000)
    );
  });

  test("an out-of-range date element falls back to its text", () => {
    expect(
      fromRichTextBlocks([
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                {
                  type: "date",
                  timestamp: 1e20,
                  format: "{date}",
                  fallback: "soon",
                },
              ],
            },
          ],
        },
      ])
    ).toEqual(
      Option.some({
        blocks: [
          { _tag: "Section", inlines: [{ _tag: "Text", text: "soon" }] },
        ],
      })
    );
  });
});
