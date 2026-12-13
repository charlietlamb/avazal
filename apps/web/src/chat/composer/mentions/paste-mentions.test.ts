import { describe, expect, test } from "bun:test";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  type Mentionable,
  markupMentions,
  pasteMentions,
} from "@/chat/composer/mentions/paste-mentions";
import { parseMarkup } from "@/chat/composer/rich-text/markup";

const person = (
  memberId: string,
  label: string,
  priority = 1
): Mentionable => ({
  label,
  priority,
  token: { _tag: "MemberMention", memberId: memberId as ExternalId },
});

const directory: readonly Mentionable[] = [
  person("U0AYUSH", "Ayush", 0),
  person("U0SHARMA", "Ayush Sharma"),
  person("U0RODRIGUES", "Ayush Rodrigues", 2),
  person("U0MAYA", "Maya Chen"),
  person("U0MAYA", "maya"),
  person("U0SAM1", "Sam"),
  person("U0SAM2", "Sam"),
  { label: "here", priority: 0, token: { _tag: "Broadcast", range: "here" } },
];

const shape = (text: string) =>
  pasteMentions(text, directory).map((piece) =>
    piece._tag === "Text"
      ? piece.text
      : `<${piece.token._tag === "MemberMention" ? piece.token.memberId : piece.label}>`
  );

describe("pasteMentions", () => {
  test("a pasted @name becomes a mention of that person", () => {
    expect(shape("@Ayush gonna ship this for ")).toEqual([
      "<U0AYUSH>",
      " gonna ship this for ",
    ]);
  });

  test("the longest name wins", () => {
    expect(shape("thanks @ayush sharma!")).toEqual([
      "thanks ",
      "<U0SHARMA>",
      "!",
    ]);
  });

  test("matches word boundaries inside handles and non-Latin names", () => {
    const names = [
      person("U1", "ren"),
      person("U2", "ren.li"),
      person("U3", "李明"),
    ];
    expect(pasteMentions("@ren.li @李明! @ren_2", names)).toMatchObject([
      { label: "ren.li" },
      { text: " " },
      { label: "李明" },
      { text: "! @ren_2" },
    ]);
  });

  test("handles, full names and broadcasts all link", () => {
    expect(shape("@maya and @Maya Chen, @here")).toEqual([
      "<U0MAYA>",
      " and ",
      "<U0MAYA>",
      ", ",
      "<here>",
    ]);
  });

  test("ambiguous, partial and email-like text stays plain", () => {
    expect(shape("@Sam ok")).toEqual(["@Sam ok"]);
    expect(shape("@Ayushi hi")).toEqual(["@Ayushi hi"]);
    expect(shape("mail ayush@ayush.dev")).toEqual(["mail ayush@ayush.dev"]);
    expect(shape("no mentions")).toEqual(["no mentions"]);
  });
});

describe("markupMentions", () => {
  test("links names inside formatted markup but not inside code", () => {
    const split = (text: string) => pasteMentions(text, directory);
    const content = markupMentions(
      parseMarkup("*@Ayush* ships `@Ayush`\n- ask @Maya Chen"),
      split
    );
    expect(content.blocks).toEqual([
      {
        _tag: "Section",
        inlines: [
          { _tag: "MemberMention", memberId: "U0AYUSH" as ExternalId },
          { _tag: "Text", text: " ships " },
          { _tag: "Text", text: "@Ayush", style: { code: true } },
        ],
      },
      {
        _tag: "List",
        style: "bullet",
        indent: 0,
        items: [
          [
            { _tag: "Text", text: "ask " },
            { _tag: "MemberMention", memberId: "U0MAYA" as ExternalId },
          ],
        ],
      },
    ]);
  });
});
