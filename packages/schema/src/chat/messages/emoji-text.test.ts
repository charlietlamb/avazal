import { expect, test } from "bun:test";
import { displayText } from "./emoji-text";
import { plainText, type RichText, textSection } from "./rich-text";

test("mixed standard shortcodes, aliases, rich tones and Unicode display once", () => {
  const rich: RichText = {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "Text", text: ":nerd_face: :+1: 🤓 " },
          { _tag: "Emoji", name: "wave", skinTone: 3 },
          { _tag: "Emoji", name: "woman-running", skinTone: 4 },
        ],
      },
    ],
  };
  expect(displayText(rich)).toBe("🤓 👍 🤓 👋🏼🏃🏽‍♀️");
  expect(displayText(textSection(displayText(rich)))).toBe(displayText(rich));
  expect(plainText(rich)).toBe(":nerd_face: :+1: 🤓 :wave::woman-running:");
});

test("code, URLs and link labels are literal", () => {
  const rich: RichText = {
    blocks: [
      { _tag: "Code", inlines: [{ _tag: "Text", text: ":nerd_face:" }] },
      {
        _tag: "Section",
        inlines: [
          { _tag: "Text", text: ":wave:", style: { code: true } },
          { _tag: "Link", url: "https://example.com/:wave:" },
          { _tag: "Link", url: "https://example.com", text: ":wave:" },
          { _tag: "Text", text: " https://example.com/:wave: :wave:" },
        ],
      },
    ],
  };
  expect(displayText(rich)).toBe(
    ":nerd_face:\n:wave:https://example.com/:wave::wave: https://example.com/:wave: 👋"
  );
});

test("custom images and unknown names preserve semantic tokens in plain inputs", () => {
  expect(
    displayText({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            {
              _tag: "Emoji",
              name: "party_parrot",
              url: "https://example.com/parrot.gif",
            },
            { _tag: "Emoji", name: "unknown" },
            {
              _tag: "Emoji",
              name: "wave",
              url: "https://example.com/override.png",
            },
          ],
        },
      ],
    })
  ).toBe(":party_parrot::unknown::wave:");
});

test("list and quote boundaries retain their plain-text structure", () => {
  expect(
    displayText({
      blocks: [
        { _tag: "Quote", inlines: [{ _tag: "Emoji", name: "nerd_face" }] },
        {
          _tag: "List",
          style: "bullet",
          indent: 0,
          items: [
            [{ _tag: "Emoji", name: "wave", skinTone: 6 }],
            [{ _tag: "Text", text: "Already 👍" }],
          ],
        },
      ],
    })
  ).toBe("🤓\n👋🏿\nAlready 👍");
});

test("URLs remain literal across schemes and styled text boundaries", () => {
  expect(
    displayText({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            {
              _tag: "Text",
              text: "HTTPS://example.com/:wave: ftp://example.com/:wave: https://example.com/",
            },
            { _tag: "Text", text: ":wave:", style: { bold: true } },
            { _tag: "Text", text: " :nerd_face:" },
          ],
        },
      ],
    })
  ).toBe(
    "HTTPS://example.com/:wave: ftp://example.com/:wave: https://example.com/:wave: 🤓"
  );
});
