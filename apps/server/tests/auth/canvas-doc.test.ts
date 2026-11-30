import { describe, expect, test } from "bun:test";
import {
  docBlocks,
  MAX_BLOCK_TEXT,
  MAX_DOC_BLOCKS,
} from "../../src/routes/shared/canvas-doc";

const TAG = /<[a-z/]/i;

describe("docBlocks", () => {
  test("drops the leading title, keeps headings, paragraphs and checklist state", () => {
    expect(
      docBlocks(
        "<h1>Board pack</h1><h2>Plan</h2><p>Cut&nbsp;10% &amp; <b>hold</b></p><div data-section-style='7'><ul><li class='checked'><span>Tell board</span><br/></li><li><span>Tell team</span></li></ul></div><ul><li>Plain bullet</li></ul><h1>Later</h1>"
      )
    ).toEqual([
      { _tag: "Heading", text: "Plan" },
      { _tag: "Paragraph", text: "Cut 10% & hold" },
      { _tag: "Check", text: "Tell board", checked: true },
      { _tag: "Check", text: "Tell team", checked: false },
      { _tag: "Paragraph", text: "Plain bullet" },
      { _tag: "Heading", text: "Later" },
    ]);
  });

  test("reads Slack's real checklist markup", () => {
    expect(
      docBlocks(
        "<div data-section-style='7' class=\"list-numbering-restart-at\"><ul id='temp:C:a'><li id='temp:C:b' value='1'><span id=\"temp:C:b\">todo</span><br/></li><li id='temp:C:c' class='checked'><span id=\"temp:C:c\">done</span><br/></li></ul></div>"
      )
    ).toEqual([
      { _tag: "Check", text: "todo", checked: false },
      { _tag: "Check", text: "done", checked: true },
    ]);
  });

  test("malformed markup never throws, never emits tags and drops script text", () => {
    const inputs = [
      "",
      "<<<>>>",
      "<p>unclosed <b>bold",
      "</div></div><li>orphan</li>",
      "<script>alert(1)</script><p>after</p>",
      "<p class='a\"b'>quotes</p>",
    ];
    for (const html of inputs) {
      const blocks = docBlocks(html);
      for (const block of blocks) {
        expect(block.text).not.toMatch(TAG);
      }
    }
    expect(
      docBlocks("<script>alert(1)</script><style>p{}</style><p>after</p>")
    ).toEqual([{ _tag: "Paragraph", text: "after" }]);
    expect(docBlocks("&#0; &#x110000; &bogus; &lt;b&gt;")).toEqual([
      { _tag: "Paragraph", text: "&#0; &#x110000; &bogus; <b>" },
    ]);
  });

  test("an oversize canvas is bounded in block count and block length", () => {
    const many = docBlocks("<p>row</p>".repeat(MAX_DOC_BLOCKS * 3));
    const long = docBlocks(`<p>${"word ".repeat(MAX_BLOCK_TEXT * 3)}</p>`);

    expect(many).toHaveLength(MAX_DOC_BLOCKS);
    expect(long).toHaveLength(1);
    expect(long[0]?.text.length).toBeLessThanOrEqual(MAX_BLOCK_TEXT);
  });
});
