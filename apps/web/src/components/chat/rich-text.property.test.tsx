import { describe, expect, test } from "bun:test";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FastCheck as fc } from "effect";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { listMarker } from "@/components/chat/rich/blocks/list-marker";
import { RichTextView } from "@/components/chat/rich-text";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";

const SEED = 20_261_129;
const directory = {
  emoji: new Map(),
  members: new Map(),
  now: new Date(2026, 10, 29, 12, 0),
} as unknown as ChatDirectory;

const HOSTILE = [
  "<xss-probe>",
  "&lt;xss-probe&gt;",
  '"><xss-probe onxss=1>',
  "<javascript:alert(1)|click>",
  "<JaVaScRiPt:alert(1)>",
  '<https://x.co/"onxss="1|label>',
  "<https://x.co|<xss-probe>>",
  "`<xss-probe>`",
  "```<xss-probe>```",
  ":xss-probe:",
  "<!date^1700000000^{date}|<xss-probe>>",
  "*",
  "_",
  "~",
  "> ",
  "• ",
  "1. ",
  "\n",
  " ",
  "a",
  "<!here>",
  "&amp;",
  "https://example.com/(a)",
];
const hostileMrkdwn = fc
  .array(fc.constantFrom(...HOSTILE), { maxLength: 30 })
  .map((pieces) => pieces.join(""));

const render = (source: string) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ChatDirectoryContext value={directory}>
        <RichTextView content={mrkdwnToRichText(source)} />
      </ChatDirectoryContext>
    </QueryClientProvider>
  );

const BLOCKED_SCRIPT_URL = "javascript:throw new Error(";
const SCRIPT_URL = /^\s*javascript:/i;
const URL_ATTRIBUTES = new Set(["href", "src", "action", "formaction"]);
const { document } = new Window();

const elementsOf = (markup: string) => {
  const host = document.createElement("div");
  host.innerHTML = markup;
  return [...host.querySelectorAll("*")];
};

describe("RichTextView markup properties", () => {
  test("message text never becomes elements, handlers or a live script URL", () => {
    fc.assert(
      fc.property(hostileMrkdwn, (source) => {
        for (const element of elementsOf(render(source))) {
          expect(element.tagName.toLowerCase()).not.toBe("xss-probe");
          for (const { name, value } of element.attributes) {
            expect(name.startsWith("on")).toBe(false);
            const url = URL_ATTRIBUTES.has(name) ? (value ?? "") : "";
            expect(
              !SCRIPT_URL.test(url) || url.startsWith(BLOCKED_SCRIPT_URL)
            ).toBe(true);
          }
        }
      }),
      { seed: SEED, numRuns: 300 }
    );
  });
});

describe("listMarker properties", () => {
  test("never throws for any nesting level or list offset", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...(["bullet", "ordered"] as const)),
        fc.nat({ max: 8 }),
        fc.nat(),
        fc.nat({ max: 10_000 }),
        (style, indent, offset, index) => {
          expect(
            listMarker(
              { _tag: "List", style, indent, offset, items: [] },
              index
            )
          ).toBeString();
        }
      ),
      { seed: SEED, numRuns: 1000 }
    );
  });

  test("third-level ordered lists count in roman numerals", () => {
    const marker = (number: number) =>
      listMarker(
        {
          _tag: "List",
          style: "ordered",
          indent: 2,
          offset: number - 1,
          items: [],
        },
        0
      );
    expect([4, 9, 14, 40, 90, 400, 1994, 3999].map(marker)).toEqual([
      "iv.",
      "ix.",
      "xiv.",
      "xl.",
      "xc.",
      "cd.",
      "mcmxciv.",
      "mmmcmxcix.",
    ]);
    expect(marker(10_000_000)).toBe("10000000.");
  });
});
