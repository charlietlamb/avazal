import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  prosePluginsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import { Plugin } from "@milkdown/kit/prose/state";
import { Window } from "happy-dom";
import {
  type DocumentFileHref,
  documentMarkup,
} from "@/documents/document/document-html";
import { codeBlockView } from "@/documents/editor/code/code-block-view";
import { mountReaderCodeCopies } from "@/documents/editor/code/code-copy";
import { slackTokenView } from "@/documents/editor/editor-canvas-nodes";
import { slackImageView } from "@/documents/editor/editor-images";
import {
  configureMarkdown,
  markdownPlugins,
} from "@/documents/editor/editor-markdown";
import { preservingSerializer } from "@/documents/editor/editor-preserve";
import { NO_LABELS } from "@/documents/slack/slack-tokens";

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

const SOURCE = `# Code

Intro <@U0123ABC> in <#C024BE91L>, <!here>, <!subteam^S0614TZR7|@finance> on <!date^1792929600^{date_short}|25 Oct>.

See [the thread](https://example.slack.com/archives/C024BE91L/p1792929600000100), [the guide](https://example.com/guide) and [notes](#notes).

![Forecast](https://example.slack.com/files/U0123ABC/F07RENEWAL/forecast.png)

\`\`\`sql
select 1;
\`\`\`

\`\`\`
plain text
second line
\`\`\`
`;

const FILES: DocumentFileHref = (fileId, variant) =>
  `/v1/chat/workspaces/W1/files/${fileId}?variant=${variant}`;

const page = new Window();
const copied: string[] = [];
let editor: Editor;
let editorRoot: HTMLElement;
let readerRoot: HTMLElement;
let unmountReader: () => void = () => undefined;

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const RENDER_TIMEOUT_MS = 2000;

const until = async (ready: () => boolean) => {
  const deadline = Date.now() + RENDER_TIMEOUT_MS;
  while (!ready() && Date.now() < deadline) {
    await settle();
  }
};

const cursorOf = (element: Element | null) =>
  element === null ? null : page.getComputedStyle(element as never).cursor;

const prose = (className: string) => {
  const host = page.document.createElement("div");
  host.className = className;
  page.document.body.append(host);
  return host as unknown as HTMLElement;
};

beforeAll(async () => {
  for (const name of GLOBALS) {
    Object.assign(globalThis, { [name]: Reflect.get(page, name) });
  }
  Object.defineProperty(page.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: (text: string) => {
        copied.push(text);
        return Promise.resolve();
      },
    },
  });
  const style = page.document.createElement("style");
  style.textContent = readFileSync(
    new URL("../documents.css", import.meta.url),
    "utf8"
  );
  page.document.head.append(style);
  editorRoot = prose("document-prose document-editor");
  editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, editorRoot);
      ctx.set(defaultValueCtx, SOURCE);
      configureMarkdown(ctx, SOURCE);
      ctx.update(prosePluginsCtx, (plugins) => [
        ...plugins,
        new Plugin({
          props: {
            nodeViews: {
              code_block: codeBlockView,
              slack_token: slackTokenView(() => NO_LABELS),
              image: slackImageView(() => FILES),
            },
          },
        }),
      ]);
    })
    .use(markdownPlugins)
    .create();
  readerRoot = prose("document-prose");
  readerRoot.innerHTML = documentMarkup(SOURCE, {
    fileHref: FILES,
    labels: NO_LABELS,
    now: new Date("2026-10-20T12:00:00Z"),
  });
  unmountReader = mountReaderCodeCopies(readerRoot);
  await until(
    () =>
      copyButtons(readerRoot).length === 2 &&
      copyButtons(editorRoot).length === 2
  );
});

afterAll(async () => {
  unmountReader();
  await editor.destroy();
  await settle();
  for (const name of GLOBALS) {
    Reflect.deleteProperty(globalThis, name);
  }
});

const copyButtons = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLButtonElement>("[data-code-copy] button"),
];

const serialize = () =>
  editor.action((ctx) =>
    preservingSerializer(ctx, SOURCE)(ctx.get(editorViewCtx).state.doc)
  );

describe("canvas code blocks in the reader", () => {
  test("every code block gets a copy chip and a language row when it has one", () => {
    const blocks = [...readerRoot.querySelectorAll("[data-code-block]")];
    expect(blocks).toHaveLength(2);
    expect(copyButtons(readerRoot)).toHaveLength(2);
    expect(blocks[0]?.querySelector("[data-code-header]")?.textContent).toBe(
      "sql"
    );
    expect(blocks[1]?.querySelector("[data-language]")).toBeNull();
    expect(readerRoot.querySelectorAll("pre")).toHaveLength(2);
  });

  test("the markup carries an empty host instead of the button", () => {
    const html = documentMarkup(SOURCE, {
      fileHref: FILES,
      labels: NO_LABELS,
      now: new Date(),
    });
    expect(html).toContain(
      '<div data-code-block=""><div data-code-copy="" data-language="sql"></div><pre><code class="language-sql">select 1;\n</code></pre>\n</div>'
    );
    expect(html).not.toContain("Copy");
  });

  test("clicking copies the code without the trailing newline", async () => {
    copyButtons(readerRoot)[1]?.click();
    await until(
      () => copyButtons(readerRoot)[1]?.getAttribute("aria-label") === "Copied"
    );
    expect(copied.at(-1)).toBe("plain text\nsecond line");
    expect(copyButtons(readerRoot)[1]?.getAttribute("aria-label")).toBe(
      "Copied"
    );
  });
});

describe("canvas code blocks in the rich editor", () => {
  test("every code block gets a copy chip outside the editable content", () => {
    const buttons = copyButtons(editorRoot);
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(
        button.closest("[data-code-copy]")?.getAttribute("contenteditable")
      ).toBe("false");
      expect(button.closest("pre")).toBeNull();
    }
    expect(
      editorRoot
        .querySelector("[data-code-copy]")
        ?.getAttribute("data-language")
    ).toBe("sql");
  });

  test("the chip never reaches the document or its Markdown", () => {
    expect(serialize()).toBe(SOURCE);
    expect(
      editor.action((ctx) =>
        ctx.get(serializerCtx)(ctx.get(editorViewCtx).state.doc)
      )
    ).not.toContain("Copy");
  });

  test("editing a code block copies its current text and keeps Markdown exact", async () => {
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    let end = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.type.name === "code_block" && node.attrs.language === "sql") {
        end = pos + node.nodeSize - 1;
      }
    });
    view.dispatch(view.state.tr.insertText("\nselect 2;", end));
    await until(() => {
      copyButtons(editorRoot)[0]?.click();
      return copied.at(-1) === "select 1;\nselect 2;";
    });
    expect(copied.at(-1)).toBe("select 1;\nselect 2;");
    expect(serialize()).toBe(
      SOURCE.replace("select 1;\n", "select 1;\nselect 2;\n")
    );
  });
});

describe("clickable canvas items", () => {
  const cursors = (root: HTMLElement) => ({
    member: cursorOf(root.querySelector("[data-member-link]")),
    channel: cursorOf(root.querySelector("[data-channel-link]")),
    here: cursorOf(root.querySelector('[data-slack-token="<!here>"]')),
    group: cursorOf(root.querySelector('[data-slack-token^="<!subteam"]')),
    date: cursorOf(root.querySelector('[data-slack-token^="<!date"]')),
    objectLink: cursorOf(root.querySelector('a[href*="/archives/"]')),
    externalLink: cursorOf(root.querySelector('a[href*="example.com/guide"]')),
    image: cursorOf(root.querySelector("img[alt='Forecast']")),
  });

  const clickable = {
    member: "pointer",
    channel: "pointer",
    objectLink: "pointer",
    externalLink: "pointer",
    image: "pointer",
  };

  test("the reader points only at things that open", () => {
    expect(cursors(readerRoot)).toEqual({
      ...clickable,
      here: "",
      group: "",
      date: "",
    });
  });

  test("the editor points only at things that open and keeps text elsewhere", () => {
    expect(cursors(editorRoot)).toEqual({
      ...clickable,
      here: "text",
      group: "text",
      date: "text",
    });
    expect(cursorOf(editorRoot.querySelector('a[href="#notes"]'))).toBe("text");
  });

  test("Slack images open only when the file proxy can serve them", () => {
    const image = slackImageView(() => () => null);
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    let found: Parameters<typeof image>[0] | null = null;
    view.state.doc.descendants((node) => {
      if (node.type.name === "image") {
        found = node;
      }
    });
    if (found === null) {
      throw new Error("missing image");
    }
    const { dom } = image(found, view, () => 0, [], {} as never);
    expect((dom as HTMLElement).dataset.slackFile).toBeUndefined();
  });
});
