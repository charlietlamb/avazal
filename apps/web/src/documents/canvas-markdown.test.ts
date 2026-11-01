import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { verifiesCanvas } from "@avazal/slack/canvas-contract";
import shapes from "@avazal/slack/canvas-shapes";
import {
  defaultValueCtx,
  Editor,
  parserCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { EditorState } from "@milkdown/kit/prose/state";
import { Window } from "happy-dom";
import {
  configureMarkdown,
  markdownPlugins,
  withSourceEnding,
} from "@/documents/editor-markdown";
import { richEditingIssue } from "@/documents/markdown-profile";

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
