import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { verifiesCanvas } from "@avazal/slack/canvas/canvas-contract";
import realCanvases from "@avazal/slack/testing/fixtures/canvas-real.json";
import shapes from "@avazal/slack/testing/fixtures/canvas-shapes.json";
import {
  defaultValueCtx,
  Editor,
  parserCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import type { Node as ProseNode } from "@milkdown/kit/prose/model";
import { EditorState } from "@milkdown/kit/prose/state";
import { Window } from "happy-dom";
import {
  configureMarkdown,
  markdownPlugins,
  withSourceEnding,
} from "@/documents/editor/editor-markdown";
import { preservingSerializer } from "@/documents/editor/editor-preserve";
import { richEditingIssue } from "@/documents/markdown/markdown-profile";

const GLOBALS = [
  "window",
  "document",
  "navigator",
  "Node",
  "Element",
  "HTMLElement",
  "MutationObserver",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const;

let editor: Editor;

beforeAll(async () => {
  const window = new Window();
  for (const name of GLOBALS) {
    Object.assign(globalThis, { [name]: Reflect.get(window, name) });
  }
  const root = window.document.createElement("div");
  window.document.body.append(root);
  editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root as unknown as HTMLElement);
      ctx.set(defaultValueCtx, "");
      configureMarkdown(ctx);
    })
    .use(markdownPlugins)
    .create();
});

afterAll(async () => {
  await editor.destroy();
  for (const name of GLOBALS) {
    Reflect.deleteProperty(globalThis, name);
  }
});

const parse = (markdown: string) =>
  editor.action((ctx) => ctx.get(parserCtx)(markdown));

const roundTrip = (markdown: string) =>
  editor.action((ctx) => ctx.get(serializerCtx)(ctx.get(parserCtx)(markdown)));

const nodeNames = (markdown: string) => {
  const names: string[] = [];
  parse(markdown).descendants((node) => {
    names.push(node.type.name);
  });
  return names;
};

describe("canvas Markdown in the rich editor", () => {
  test.each([
    "::: {.callout}\nUpdated : contracts aren't stored in the CRM yet\n:::\n",
    "Intro\n\n::: {.callout}\nFirst paragraph\n\nSecond **bold** paragraph\n:::\n\nOutro\n",
    "::: {.callout}\n\nPadded body\n\n:::\n",
    "::: {.callout}\n- one\n- two\n:::\n",
    "::: {.callout}\nOuter\n\n::: {.callout}\nInner\n:::\n:::\n",
    "Hello <@U0123ABC>\n",
    "Ping <@U0123ABC|maya> please\n",
    "See <#C024BE91L> and <#C024BE91L|general>\n",
    "<!here> standup moved\n",
    "Heads up <!channel> and <!everyone>\n",
    "Ask <!subteam^S0614TZR7|@design-team>\n",
    "As of <!date^1792922400^{date_short}|26 Oct>, of the 105 paid accounts\n",
    "Due <!date^1792922400^{date_short} at {time}^https://example.com|26 Oct at 09:00> sharp\n",
    "**<@U0123ABC>** owns [<#C024BE91L|general>](https://example.com)\n",
    "::: {.callout}\nOwner: <@U0123ABC> as of <!date^1792922400^{date_short}|26 Oct>\n:::\n",
    "- [ ] <@U0123ABC> to follow up\n",
    "<@U0123ABC> said **yes** and _no_ to <!here>\n",
    "::: {.callout}\n<!channel> **ship** it\n:::\n\n*Done* by __<@U0123ABC>__\n",
    "Intro\n::: {.callout}\nTight\n:::\nOutro\n",
    "Intro\n::: {.callout}\nTight before\n:::\n\nOutro\n",
    "Intro\n\n::: {.callout}\nTight after\n:::\nOutro\n",
    "::: {.callout}\n\nPadded start only\n:::\n",
    "::: {.callout}\nPadded end only\n\n:::\n",
    "::: {.callout}\n:::\n",
    "::: {.callout}\n\n:::\n",
    "::: {.callout}\nOne\n:::\n::: {.callout}\nTwo\n:::\n",
    "Owner ![](@U0123ABC) and ![](#C024BE91L)\n",
  ])("round-trips %j", (markdown) => {
    expect(roundTrip(markdown)).toBe(markdown);
  });

  test("keeps untouched callouts and tokens when another block is edited", () => {
    const callout =
      "::: {.callout}\nUpdated : owned by <@U0123ABC> <!here>\n:::\n\n";
    const markdown = `${callout}As of <!date^1792922400^{date_short}|26 Oct>, of the 105 paid\n`;
    const doc = parse(markdown);
    const last = doc.content.size - (doc.lastChild?.nodeSize ?? 0) + 1;
    const edited = EditorState.create({ doc }).tr.insertText(
      "Note: ",
      last
    ).doc;
    expect(editor.action((ctx) => ctx.get(serializerCtx)(edited))).toBe(
      `${callout}Note: As of <!date^1792922400^{date_short}|26 Oct>, of the 105 paid\n`
    );
  });

  test("keeps tokens literal inside code", () => {
    const markdown = "Use `<@U0123ABC>` here\n\n```\n<!here>\n```\n";
    expect(roundTrip(markdown)).toBe(markdown);
    expect(nodeNames(markdown)).not.toContain("slack_token");
  });

  test("parses callouts and tokens into dedicated nodes", () => {
    const names = nodeNames(
      "::: {.callout}\nAs of <!date^1792922400^{date_short}|26 Oct>, <@U1>\n:::\n"
    );
    expect(names.filter((name) => name === "callout")).toHaveLength(1);
    expect(names.filter((name) => name === "slack_token")).toHaveLength(2);
  });

  test("leaves an unclosed fence as text", () => {
    expect(nodeNames(":::note\nkeep\n")).not.toContain("callout");
  });
});

const TABLE_DELIMITER_DRIFT = new Set(["table"]);

describe("Slack canvas shapes in the rich editor", () => {
  test.each(
    shapes
      .filter((shape) => !TABLE_DELIMITER_DRIFT.has(shape.name))
      .map((shape) => [shape.name, shape.markdown] as const)
  )("%s round-trips byte for byte", (_, markdown) => {
    expect(richEditingIssue(markdown)).toBeNull();
    expect(withSourceEnding(markdown, roundTrip(markdown))).toBe(markdown);
    expect(roundTrip(`${markdown}\n`)).toBe(`${markdown}\n`);
  });

  test.each(
    shapes
      .filter((shape) => TABLE_DELIMITER_DRIFT.has(shape.name))
      .map((shape) => [shape.name, shape.markdown] as const)
  )("%s keeps every cell and only compacts the delimiter row", (_, markdown) => {
    const serialized = withSourceEnding(markdown, roundTrip(markdown));
    expect(serialized).toBe(markdown.replace("| --- | --- |", "| - | - |"));
    expect(
      verifiesCanvas(
        { title: "Plan", markdown },
        { title: "Plan", markdown: serialized }
      )
    ).toBe(true);
  });

  test("keeps callout spacing when a neighbouring block is edited", () => {
    const markdown = "Intro\n::: {.callout}\nTight\n:::\nOutro\n";
    const doc = parse(markdown);
    const edited = EditorState.create({ doc }).tr.insertText("New ", 1).doc;
    expect(editor.action((ctx) => ctx.get(serializerCtx)(edited))).toBe(
      "New Intro\n::: {.callout}\nTight\n:::\nOutro\n"
    );
  });
});

const real = (name: string) =>
  realCanvases.find((canvas) => canvas.name === name)?.markdown ?? "";

type Edit = (doc: ProseNode) => ProseNode;

const preserved = (markdown: string, edit: Edit = (doc) => doc) =>
  editor.action((ctx) =>
    preservingSerializer(ctx, markdown)(edit(ctx.get(parserCtx)(markdown)))
  );

const textAt = (doc: ProseNode, needle: string) => {
  let found = -1;
  doc.descendants((node, pos) => {
    const index = node.isText ? (node.text ?? "").indexOf(needle) : -1;
    if (found === -1 && index !== -1) {
      found = pos + index;
    }
    return found === -1;
  });
  if (found === -1) {
    throw new Error(`missing ${needle}`);
  }
  return found;
};

const insertAt =
  (needle: string, text: string): Edit =>
  (doc) =>
    EditorState.create({ doc }).tr.insertText(text, textAt(doc, needle)).doc;

const toggleTaskWith =
  (needle: string): Edit =>
  (doc) => {
    const at = doc.resolve(textAt(doc, needle));
    for (let depth = at.depth; depth > 0; depth--) {
      const node = at.node(depth);
      if (node.type.name === "list_item") {
        return EditorState.create({ doc }).tr.setNodeMarkup(
          at.before(depth),
          undefined,
          { ...node.attrs, checked: node.attrs.checked !== true }
        ).doc;
      }
    }
    throw new Error(`no task around ${needle}`);
  };

const lineWith = (markdown: string, needle: string) =>
  markdown.split("\n").find((line) => line.includes(needle)) ?? "";

describe("real Slack canvases in the rich editor", () => {
  test.each(
    realCanvases.map((canvas) => [canvas.name, canvas.markdown] as const)
  )("%s opens for rich editing and saves byte for byte", (_, markdown) => {
    expect(richEditingIssue(markdown)).toBeNull();
    expect(preserved(markdown)).toBe(markdown);
  });

  test("keeps emphasis next to a Slack date", () => {
    const markdown =
      "**Updated** ![](slack_date:2026-10-27)**:** contracts\n\nAs of ![](slack_date:2026-10-26), of the 105\n";
    expect(roundTrip(markdown)).toBe(markdown);
    expect(
      nodeNames(markdown).filter((name) => name === "slack_token")
    ).toHaveLength(2);
  });

  test("parses column layouts, Slack images and dates into editor nodes", () => {
    const doc = parse(real("roadmap-layout-images"));
    const opens: string[] = [];
    const images: string[] = [];
    doc.descendants((node) => {
      if (node.type.name === "callout") {
        opens.push(String(node.attrs.open));
      }
      if (node.type.name === "image") {
        images.push(String(node.attrs.src));
      }
    });
    expect(opens).toEqual([
      "::: {.layout}",
      "::: {.column}",
      "::: {.layout}",
      "::: {.column}",
    ]);
    expect(images).toEqual([
      "https://example.slack.com/files/U0000000016/F0000000029/image.png",
      "https://example.slack.com/files/U0000000016/F0000000030/image.png",
    ]);
  });

  test("toggling one checklist item changes only its box", () => {
    const markdown = real("planning-checklists");
    const line = lineWith(markdown, "<@U0000000013> garnet rocketro");
    expect(preserved(markdown, toggleTaskWith(" garnet rocketro"))).toBe(
      markdown.replace(line, line.replace("[ ]", "[x]"))
    );
  });

  test("toggling a nested item keeps Slack's four space indent", () => {
    const markdown = real("planning-checklists");
    const line = lineWith(markdown, "summit beta stone");
    expect(line.startsWith("    * [ ]")).toBe(true);
    expect(preserved(markdown, toggleTaskWith("summit beta stone"))).toBe(
      markdown.replace(line, line.replace("[ ]", "[x]"))
    );
  });

  test("editing text inside the callout keeps the date and every other byte", () => {
    const markdown = real("spec-callout-dates");
    expect(preserved(markdown, insertAt("orbitorbi beta'm", "Edited "))).toBe(
      markdown.replace("orbitorbi beta'm", "Edited orbitorbi beta'm")
    );
  });

  test("editing an item next to a column layout keeps the layout and image", () => {
    const markdown = real("roadmap-layout-images");
    expect(preserved(markdown, insertAt("forest field cedar", "new "))).toBe(
      markdown.replace("forest field cedar", "new forest field cedar")
    );
  });

  test("editing a table cell keeps Slack's compact table shape", () => {
    const markdown = real("spec-callout-dates");
    expect(preserved(markdown, insertAt("Velvetve: ", "New "))).toBe(
      markdown.replace("|Velvetve: ", "|New Velvetve: ")
    );
  });

  test("editing a list item keeps the rest of the spec", () => {
    const markdown = real("spec-callout-dates");
    expect(preserved(markdown, insertAt("Lanternla.", "x"))).toBe(
      markdown.replace("Lanternla.", "xLanternla.")
    );
  });

  test("appending a paragraph keeps the existing document", () => {
    const markdown = real("notes-code-divider");
    const output = preserved(markdown, (doc) => {
      const paragraph = doc.type.schema.nodes.paragraph?.create(
        null,
        doc.type.schema.text("Appended")
      );
      return paragraph === undefined
        ? doc
        : doc.copy(doc.content.addToEnd(paragraph));
    });
    expect(output).toBe(`${markdown}\n\nAppended`);
  });

  test("orphaned indented checklist items become a nested list", () => {
    const markdown = [
      "## Agent Refactor",
      "",
      "        * [ ] <@U0BLTEB82R4> Find all locations related to auth logic",
      "        * [ ] <@U0BLTEB82R4> auth qa -- impersonate cleanly",
      "",
      "* [x] <@U0A4D5VEARG>  Stop responding",
      "",
      "```",
      "    * [ ] stays code inside a fence",
      "```",
      "",
    ].join("\n");
    const names = nodeNames(markdown);
    expect(names.filter((name) => name === "code_block")).toHaveLength(1);
    expect(names.filter((name) => name === "list_item")).toHaveLength(3);
    expect(preserved(markdown)).toBe(markdown);
    expect(preserved(markdown, insertAt("Stop responding", "x"))).toBe(
      markdown.replace("Stop responding", "xStop responding")
    );
    const toggled = preserved(markdown, toggleTaskWith("auth qa"));
    expect(toggled).toContain("[x] <@U0BLTEB82R4> auth qa");
    expect(toggled).toContain("* [x] <@U0A4D5VEARG>  Stop responding");
    expect(toggled).toContain("    * [ ] stays code inside a fence");
  });
});
