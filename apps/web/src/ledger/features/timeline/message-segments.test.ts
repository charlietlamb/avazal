import { expect, test } from "bun:test";
import { messageSegments } from "@/ledger/features/timeline/message-segments";

test("a written mention becomes its own segment", () => {
  expect(messageSegments("@Charlie can you check the retries?")).toEqual([
    { mention: true, text: "@Charlie" },
    { mention: false, text: " can you check the retries?" },
  ]);
});

test("a Slack mention named at ingest reads as the person's name", () => {
  expect(messageSegments("<@U07CHARLIE|Charlie> can you look?")).toEqual([
    { mention: true, text: "@Charlie" },
    { mention: false, text: " can you look?" },
  ]);
});

test("a Slack mention reads as its label, or someone without one", () => {
  expect(messageSegments("ping <@U01ABC|Maya> and <@W02XYZ>")).toEqual([
    { mention: false, text: "ping " },
    { mention: true, text: "@Maya" },
    { mention: false, text: " and " },
    { mention: true, text: "@someone" },
  ]);
});

test("Slack escapes read as their characters", () => {
  expect(messageSegments("R&amp;D &lt;3 &gt;")).toEqual([
    { mention: false, text: "R&D <3 >" },
  ]);
});

test("an email address is not a mention", () => {
  expect(messageSegments("mail dan@acme.com")).toEqual([
    { mention: false, text: "mail dan@acme.com" },
  ]);
});

test("a written mention leaves the sentence's punctuation outside", () => {
  expect(messageSegments("thanks @charlie.")).toEqual([
    { mention: false, text: "thanks " },
    { mention: true, text: "@charlie" },
    { mention: false, text: "." },
  ]);
});

test("Slack broadcasts are mentions, links and channels read as text", () => {
  expect(
    messageSegments(
      "<!here> see <#C01SUP|support> and <https://acme.com/x|the doc>"
    )
  ).toEqual([
    { mention: true, text: "@here" },
    { mention: false, text: " see #support and the doc" },
  ]);
});

test("shortcodes read as emoji around mentions, custom names as written", () => {
  expect(
    messageSegments(
      ":hourglass_flowing_sand: <@U1|Maya> :wave::skin-tone-5: :partyparrot:"
    )
  ).toEqual([
    { mention: false, text: "⏳ " },
    { mention: true, text: "@Maya" },
    { mention: false, text: " 👋🏾 :partyparrot:" },
  ]);
});

test("text without mentions stays one segment", () => {
  expect(messageSegments("picking it up")).toEqual([
    { mention: false, text: "picking it up" },
  ]);
});
