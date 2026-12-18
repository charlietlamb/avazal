import { describe, expect, test } from "bun:test";
import { canvasBlockPlan } from "../../src/canvas/canvas-block-plan";
import { canvasExport } from "../../src/canvas/canvas-contract";
import { canvasHtmlBlocks } from "../../src/canvas/canvas-html-blocks";
import live from "../fixtures/canvas-blocks-live.json";

const remote = canvasExport(live.markdown)?.markdown ?? "";
const html = live.html;

const id = (suffix: string) => `temp:C:bEC${suffix}`;
const INTRO = id("0000000000000000000000063");
const STEPS = id("0000000000000000000000196");
const TODO_LIST = id("0000000000000000000000041");
const SMALL = id("000000000000000000000016f");
const BREAKS = id("0000000000000000000000123");
const LAST = id("000000000000000000000020e");

const edit = (from: string, to: string, source = remote) => {
  expect(source).toContain(from);
  return source.replace(from, to);
};

const plan = (
  local: string,
  base = remote,
  current = remote,
  currentHtml = html
) => canvasBlockPlan({ base, local, remote: current, html: currentHtml });

describe("canvasHtmlBlocks", () => {
  test("drops the title and Slack's empty paragraphs and groups code lines", () => {
    const blocks = canvasHtmlBlocks(html)?.map(({ kind, id: blockId }) => [
      kind,
      blockId?.slice(-6) ?? null,
    ]);
    expect(blocks).toEqual([
      ["h1", "3d11df"],
      ["p", "110c83"],
      ["h2", "832956"],
      ["list", "cbad85"],
      ["list", "8ae351"],
      ["quote", null],
      ["code", null],
      ["hr", null],
      ["table", null],
      ["h3", "9b1b0f"],
      ["p", "ffdb53"],
      ["p", "3e446e"],
    ]);
  });
});

describe("canvasBlockPlan", () => {
  test("replaces only the edited paragraph", () => {
    const result = plan(edit("Last paragraph.", "Last paragraph, edited."));
    expect(result).toMatchObject({
      _tag: "Steps",
      steps: [
        { _tag: "ReplaceBlock", id: LAST, markdown: "Last paragraph, edited." },
      ],
      expected: edit("Last paragraph.", "Last paragraph, edited."),
      overwritten: false,
    });
  });

  test("replaces a whole list when one item changes", () => {
    const result = plan(edit("* [ ] todo", "* [x] todo"));
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.steps).toEqual([
        {
          _tag: "ReplaceBlock",
          id: TODO_LIST,
          markdown: "* [x] todo\n* [x] done",
        },
      ]);
    }
  });

  test("inserts new paragraphs after their anchor in reading order", () => {
    const result = plan(edit("### Small", "### Small\n\nOne\n\nTwo"));
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.steps).toEqual([
        { _tag: "InsertAfter", id: SMALL, markdown: "Two" },
        { _tag: "InsertAfter", id: SMALL, markdown: "One" },
      ]);
    }
  });

  test("deletes a removed paragraph", () => {
    const result = plan(edit("\n\nLast paragraph.", ""));
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.steps).toEqual([{ _tag: "DeleteBlock", id: LAST }]);
    }
  });

  test("keeps a Slack edit to another paragraph and sends only ours", () => {
    const slack = edit("Last paragraph.", "Last paragraph from Slack.");
    const local = edit("## Steps", "## Next steps");
    const result = plan(local, remote, slack);
    expect(result).toMatchObject({
      _tag: "Steps",
      steps: [{ _tag: "ReplaceBlock", id: STEPS, markdown: "## Next steps" }],
      expected: edit("## Steps", "## Next steps", slack),
      overwritten: false,
    });
  });

  test("the later edit wins when both sides changed the same paragraph", () => {
    const slack = edit("Last paragraph.", "Slack wording.");
    const local = edit("Last paragraph.", "Avazal wording.");
    const result = plan(local, remote, slack);
    expect(result).toMatchObject({
      _tag: "Steps",
      steps: [{ _tag: "ReplaceBlock", id: LAST, markdown: "Avazal wording." }],
      expected: local,
      overwritten: true,
    });
  });

  test("keeps paragraphs both sides inserted at the same place", () => {
    const slack = edit("Last paragraph.", "Last paragraph.\n\nFrom Slack.");
    const local = edit("Last paragraph.", "Last paragraph.\n\nFrom Avazal.");
    const slackHtml = html.replace(
      "</p></div>",
      '</p><p id="temp:C:bECslack1" class="line">From Slack.</p></div>'
    );
    const result = plan(local, remote, slack, slackHtml);
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.overwritten).toBe(false);
      expect(result.steps).toEqual([
        {
          _tag: "InsertAfter",
          id: "temp:C:bECslack1",
          markdown: "From Avazal.",
        },
      ]);
      expect(result.expected.endsWith("From Slack.\n\nFrom Avazal.")).toBe(
        true
      );
    }
  });

  test("sends Slack's hard breaks for edited multi-line paragraphs", () => {
    const result = plan(edit("line two", "line 2"));
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.steps).toEqual([
        { _tag: "ReplaceBlock", id: BREAKS, markdown: "Line one\\\nline 2" },
      ]);
    }
  });

  test("leaves untouched blocks without ids alone", () => {
    const result = plan(edit("Intro with", "Opening with"));
    expect(result._tag).toBe("Steps");
    if (result._tag === "Steps") {
      expect(result.steps.map((step) => step._tag)).toEqual(["ReplaceBlock"]);
      expect(result.steps[0]).toMatchObject({ id: INTRO });
    }
  });

  test("falls back when an edit touches a block without an id", () => {
    expect(plan(edit("const a = 1;", "const a = 2;"))._tag).toBe("Unmapped");
  });

  test("falls back when the html and Markdown disagree", () => {
    expect(
      canvasBlockPlan({
        base: remote,
        local: edit("Last paragraph.", "Changed."),
        remote: `${remote}\n\nExtra`,
        html,
      })._tag
    ).toBe("Unmapped");
  });

  test("reports no steps when nothing changed", () => {
    expect(plan(remote)).toMatchObject({
      _tag: "Steps",
      steps: [],
      expected: remote,
      overwritten: false,
    });
  });
});
