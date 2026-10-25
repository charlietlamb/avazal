import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  Inline,
  RichText,
  RichTextText,
} from "@avazal/schema/chat-rich-text";
import { mrkdwnToRichText } from "../src/mapping/mrkdwn";

const id = (value: string) => ExternalId.make(value);
const t = (text: string): RichTextText => ({ _tag: "Text", text });
const line = (...inlines: readonly Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

describe("mrkdwnToRichText", () => {
  test.each<[string, RichText]>([
    ["<@U123>", line({ _tag: "MemberMention", memberId: id("U123") })],
    [
      "<@W123|bobby> has joined the channel",
      line(
        { _tag: "MemberMention", memberId: id("W123") },
        t(" has joined the channel")
      ),
    ],
    [
      "<#C123>",
      line({ _tag: "ConversationMention", conversationExternalId: id("C123") }),
    ],
    [
      "<#C123|general>",
      line({ _tag: "ConversationMention", conversationExternalId: id("C123") }),
    ],
    ["<!subteam^S123>", line({ _tag: "GroupMention", groupId: id("S123") })],
    [
      "<!subteam^S123|@eng>",
      line({ _tag: "GroupMention", groupId: id("S123") }),
    ],
    ["<!here>", line({ _tag: "Broadcast", range: "here" })],
    ["<!channel|@channel>", line({ _tag: "Broadcast", range: "channel" })],
    ["<!everyone>", line({ _tag: "Broadcast", range: "everyone" })],
    [
      "<!date^1392734382^{date_num} {time_secs}^https://example.com|2014-02-18 6:39:42 AM>",
      line({
        _tag: "Date",
        at: new Date(1_392_734_382_000),
        format: "{date_num} {time_secs}",
        fallback: "2014-02-18 6:39:42 AM",
      }),
    ],
    ["<https://x.com>", line({ _tag: "Link", url: "https://x.com" })],
    [
      "<https://x.com/?a=1&amp;b=2|the &amp; label>",
      line({
        _tag: "Link",
        url: "https://x.com/?a=1&b=2",
        text: "the & label",
      }),
    ],
    [
      "<mailto:a@b.co|a@b.co>",
      line({ _tag: "Link", url: "mailto:a@b.co", text: "a@b.co" }),
    ],
    ["*bold*", line({ _tag: "Text", text: "bold", style: { bold: true } })],
    [
      "_italic_",
      line({ _tag: "Text", text: "italic", style: { italic: true } }),
    ],
    [
      "~strike~",
      line({ _tag: "Text", text: "strike", style: { strike: true } }),
    ],
    [
      "*bold _both_*",
      line(
        { _tag: "Text", text: "bold ", style: { bold: true } },
        { _tag: "Text", text: "both", style: { bold: true, italic: true } }
      ),
    ],
    [
      "*<https://x.com|bold link>*",
      line({
        _tag: "Link",
        url: "https://x.com",
        text: "bold link",
        style: { bold: true },
      }),
    ],
    [
      "`co*de* &lt;b&gt;`",
      line({ _tag: "Text", text: "co*de* <b>", style: { code: true } }),
    ],
    [
      "```\nconst a = 1;\nconst b = <https://x.com|x>;\n```",
      {
        blocks: [
          {
            _tag: "Code",
            inlines: [
              t("const a = 1;\nconst b = "),
              { _tag: "Link", url: "https://x.com", text: "x" },
              t(";"),
            ],
          },
        ],
      },
    ],
    [
      "intro\n```pre```\noutro",
      {
        blocks: [
          { _tag: "Section", inlines: [t("intro")] },
          { _tag: "Code", inlines: [t("pre")] },
          { _tag: "Section", inlines: [t("outro")] },
        ],
      },
    ],
    [
      "&gt; quoted\n&gt; again\nplain",
      {
        blocks: [
          { _tag: "Quote", inlines: [t("quoted\nagain")] },
          { _tag: "Section", inlines: [t("plain")] },
        ],
      },
    ],
    ["> raw quote", { blocks: [{ _tag: "Quote", inlines: [t("raw quote")] }] }],
    ["line one\nline two", line(t("line one\nline two"))],
    ["- item\n- item", line(t("- item\n- item"))],
    [":wave:", line({ _tag: "Emoji", name: "wave" })],
    [
      ":wave::skin-tone-2: hi",
      line({ _tag: "Emoji", name: "wave", skinTone: 2 }, t(" hi")),
    ],
    ["at 10:30:45 sharp", line(t("at 10:30:45 sharp"))],
    ["a &amp;lt; b &gt; c &amp; d", line(t("a &lt; b > c & d"))],
    ["snake_case_name and 2*3*4", line(t("snake_case_name and 2*3*4"))],
    ["* not bold *", line(t("* not bold *"))],
    ["unclosed <tag and `tick", line(t("unclosed <tag and `tick"))],
    ["", { blocks: [] }],
  ])("%p", (source, expected) => {
    expect(mrkdwnToRichText(source)).toEqual(expected);
  });
});
