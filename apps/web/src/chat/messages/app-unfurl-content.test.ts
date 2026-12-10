import { expect, test } from "bun:test";
import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { withoutAppUnfurlLinks } from "./app-unfurl-content";

const url = "https://claude.ai/share/example";
const title = "Monetary spend limits";
const attachment = {
  _tag: "ProviderBlocks",
  provider: "slack",
  frame: { source: null, iconUrl: null, color: null },
  payload: [
    {
      type: "card",
      title: { type: "mrkdwn", text: `<${url}|${title}>` },
      subtitle: { type: "mrkdwn", text: "<https://claude.ai/|Doc in Claude>" },
    },
  ],
} as const satisfies Attachment;

const section = (link: string, label?: string): RichText["blocks"][number] => ({
  _tag: "Section",
  inlines: [{ _tag: "Link", url: link, text: label }],
});

test("the app card replaces a standalone duplicate link, not other message content", () => {
  const sentence = {
    _tag: "Section",
    inlines: [
      { _tag: "Text", text: "Read " },
      { _tag: "Link", url, text: title },
    ],
  } as const;
  const preserved = [
    section(url, "my notes"),
    section(`${url}#appendix`, title),
    section("https://share.cleanshot.com/example", "Screenshot"),
    section("https://app.avazal.com/files?document=doc_1", "Billing draft"),
    sentence,
  ];
  const content = { blocks: [section(url), section(url, title), ...preserved] };
  expect(withoutAppUnfurlLinks(content, [attachment])).toEqual({
    blocks: preserved,
  });
  expect(
    withoutAppUnfurlLinks(content, [{ ...attachment, frame: null }])
  ).toEqual(content);
});

test("a full card or an in-app title does not replace the inline link", () => {
  const [card] = attachment.payload;
  const image = {
    image_url: "https://example.com/image.png",
    alt_text: "Chart",
  };
  const claude = { blocks: [section(url, title)] };
  const unrelatedCard = {
    icon: image,
    subtitle: { type: "mrkdwn", text: "<https://claude.ai/|Shared by Claude>" },
  };
  for (const extra of [{ hero_image: image }, unrelatedCard]) {
    expect(
      withoutAppUnfurlLinks(claude, [
        { ...attachment, payload: [{ ...card, ...extra }] },
      ])
    ).toEqual(claude);
  }

  const object = "https://app.avazal.com/files?document=doc_1";
  const document = { blocks: [section(object, title)] };
  expect(
    withoutAppUnfurlLinks(document, [
      {
        ...attachment,
        payload: [
          { ...card, title: { type: "mrkdwn", text: `<${object}|${title}>` } },
        ],
      },
    ])
  ).toEqual(document);
});

test("a duplicate link on its own line leaves surrounding Slack text and inline links intact", () => {
  const caption = { _tag: "Text", text: "For review" } as const;
  const link = { _tag: "Link", url, text: title } as const;
  const newline = { _tag: "Text", text: "\n" } as const;
  const prefix = {
    _tag: "Text",
    text: "Read ",
    style: { bold: true },
  } as const;
  const input = {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          link,
          newline,
          caption,
          newline,
          link,
          { ...prefix, text: "\nRead " },
          link,
          newline,
          link,
        ],
      },
    ],
  } as const;
  expect(withoutAppUnfurlLinks(input, [attachment])).toEqual({
    blocks: [
      {
        _tag: "Section",
        inlines: [{ ...caption, text: "For review\n" }, prefix, link],
      },
    ],
  });
});

test("unrelated paragraph breaks and text styles survive deduplication", () => {
  const prose = {
    _tag: "Text",
    text: "First\n\nSecond",
    style: { bold: true },
  } as const;
  const input = {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { ...prose, text: "First\n\nSecond\n" },
          { _tag: "Link", url, text: title },
        ],
      },
    ],
  } as const;
  expect(withoutAppUnfurlLinks(input, [attachment])).toEqual({
    blocks: [{ _tag: "Section", inlines: [prose] }],
  });
});
