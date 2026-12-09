import { expect, test } from "bun:test";
import { slackBlocks } from "@/ledger/features/event/slack-markup";

test("plain text stays one block of one run", () => {
  expect(slackBlocks("staging is green")).toEqual([
    { kind: "text", runs: [{ kind: "text", text: "staging is green" }] },
  ]);
});

test("mentions, channels, broadcasts and links read like Slack", () => {
  expect(
    slackBlocks(
      "<@U1|Maya> <@U2> in <#C1|team> <!here> <!subteam^S1|@eng> see <https://a.co/x?a=1&amp;b=2|the doc> or <https://b.co>"
    )
  ).toEqual([
    {
      kind: "text",
      runs: [
        { kind: "mention", text: "@Maya" },
        { kind: "text", text: " " },
        { kind: "mention", text: "@someone" },
        { kind: "text", text: " in " },
        { kind: "mention", text: "#team" },
        { kind: "text", text: " " },
        { kind: "mention", text: "@here" },
        { kind: "text", text: " " },
        { kind: "mention", text: "@eng" },
        { kind: "text", text: " see " },
        { kind: "link", text: "the doc", url: "https://a.co/x?a=1&b=2" },
        { kind: "text", text: " or " },
        { kind: "link", text: "https://b.co", url: "https://b.co" },
      ],
    },
  ]);
});

test("bold, italic, strike and inline code become styled runs", () => {
  expect(slackBlocks("*ship* _now_ ~later~ `x &lt; y`, ok")).toEqual([
    {
      kind: "text",
      runs: [
        { kind: "text", text: "ship", style: { bold: true } },
        { kind: "text", text: " " },
        { kind: "text", text: "now", style: { italic: true } },
        { kind: "text", text: " " },
        { kind: "text", text: "later", style: { strike: true } },
        { kind: "text", text: " " },
        { kind: "text", text: "x < y", style: { code: true } },
        { kind: "text", text: ", ok" },
      ],
    },
  ]);
});

test("fences become code blocks and quoted lines group into a quote", () => {
  expect(
    slackBlocks(
      "before\n```\nconst a = 1 &amp;&amp; 2;\n```\n&gt; one\n&gt; two\nafter"
    )
  ).toEqual([
    { kind: "text", runs: [{ kind: "text", text: "before" }] },
    { kind: "code", text: "const a = 1 && 2;" },
    { kind: "quote", runs: [{ kind: "text", text: "one\ntwo" }] },
    { kind: "text", runs: [{ kind: "text", text: "after" }] },
  ]);
});

test("shortcodes, aliases and skin tones become emoji, outside code only", () => {
  expect(
    slackBlocks(
      ":white_check_mark: *:tada: done* :+1::skin-tone-3: :thumbsup: `:eyes:` <https://a.co|:rocket: ship>"
    )
  ).toEqual([
    {
      kind: "text",
      runs: [
        { kind: "text", text: "✅ " },
        { kind: "text", text: "🎉 done", style: { bold: true } },
        { kind: "text", text: " 👍🏼 👍 " },
        { kind: "text", text: ":eyes:", style: { code: true } },
        { kind: "text", text: " " },
        { kind: "link", text: "🚀 ship", url: "https://a.co" },
      ],
    },
  ]);
});

test("unknown and custom emoji names stay as written", () => {
  expect(slackBlocks(":not_an_emoji: :partyparrot: at 16:05:30")).toEqual([
    {
      kind: "text",
      runs: [
        { kind: "text", text: ":not_an_emoji: :partyparrot: at 16:05:30" },
      ],
    },
  ]);
});

test("asterisks inside words are left alone", () => {
  expect(slackBlocks("2*3*4 is a_b_c")).toEqual([
    { kind: "text", runs: [{ kind: "text", text: "2*3*4 is a_b_c" }] },
  ]);
});
