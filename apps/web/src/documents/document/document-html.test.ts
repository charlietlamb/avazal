import { describe, expect, test } from "bun:test";
import realCanvases from "@avazal/slack/testing/fixtures/canvas-real.json";
import shapes from "@avazal/slack/testing/fixtures/canvas-shapes.json";
import { Window } from "happy-dom";
import {
  type DocumentFileHref,
  documentMarkup,
} from "@/documents/document/document-html";
import type { SlackTokenLabels } from "@/documents/slack/slack-tokens";

const NOW = new Date("2026-10-20T12:00:00Z");
const NO_FILES: DocumentFileHref = () => null;
const FILES = (fileId: string, variant: "thumb" | "full") =>
  `/v1/chat/workspaces/W1/files/${fileId}?variant=${variant}`;
const LABELS: SlackTokenLabels = {
  channel: (id) => (id === "C024BE91L" ? "general" : undefined),
  member: (id) => (id === "U0123ABC" ? "Maya Chen" : undefined),
};

const page = new Window().document;
const TOKEN_SOURCE = /<[@#!]|!\[\]\(/;
const CALLOUT_OPEN = /^::: \{\.(?:callout|layout|column)\}$/gm;
const TOKENS = /<[@#!][^>\n]*>|!\[\]\((?:[@#][A-Z0-9]+|slack_date:[\d-]+)\)/g;

const render = (markdown: string, fileHref = NO_FILES) => {
  const host = page.createElement("div");
  host.innerHTML = documentMarkup(markdown, {
    fileHref,
    labels: LABELS,
    now: NOW,
  });
  return host as unknown as HTMLElement;
};

const tokenTexts = (host: HTMLElement) =>
  [...host.querySelectorAll("[data-slack-token]")].map(
    (node) => node.textContent
  );

describe("read-only document rendering", () => {
  test("renders callouts as boxes with their Markdown body", () => {
    const host = render(
      "Intro\n::: {.callout}\nUpdated : **bold** body\n\n- one\n:::\nOutro"
    );
    const callout = host.querySelector("[data-callout]");
    expect(callout?.querySelector("strong")?.textContent).toBe("bold");
    expect(callout?.querySelector("li")?.textContent).toBe("one");
    expect(host.textContent).not.toContain(":::");
    expect([...host.children].map((child) => child.tagName)).toEqual([
      "P",
      "DIV",
      "P",
    ]);
  });

  test("renders padded, empty and nested callouts", () => {
    expect(render("::: {.callout}\n\nPadded\n\n:::").innerHTML).toBe(
      '<div data-callout="" data-kind="callout"><p>Padded</p>\n</div>\n'
    );
    expect(
      render("::: {.callout}\n:::").querySelector("[data-callout]")
    ).not.toBeNull();
    expect(
      render(
        "::: {.callout}\nOuter\n\n::: {.callout}\nInner\n:::\n:::"
      ).querySelectorAll("[data-callout]")
    ).toHaveLength(2);
  });

  test("leaves an unclosed fence as text", () => {
    const host = render(":::note\nkeep");
    expect(host.querySelector("[data-callout]")).toBeNull();
    expect(host.textContent).toContain(":::note");
  });

  test("labels every Slack token like the editor", () => {
    const host = render(
      "<!here> <@U0123ABC> in <#C024BE91L> with <!subteam^S1|@design> on <!date^1792929600^{date_num}|25 Oct> and ![](@U0123ABC) ![](#C024BE91L)"
    );
    expect(tokenTexts(host)).toEqual([
      "@here",
      "@Maya Chen",
      "#general",
      "@design",
      "2026-10-25",
      "@Maya Chen",
      "#general",
    ]);
    expect(host.querySelector("img")).toBeNull();
  });

  test("renders a line that starts with a broadcast as a paragraph", () => {
    const host = render("<!channel> standup moved\n\n<@U0999|maya> ok");
    expect(host.querySelectorAll("p")).toHaveLength(2);
    expect(tokenTexts(host)).toEqual(["@channel", "@maya"]);
  });

  test("keeps tokens literal inside code", () => {
    const host = render("Use `<@U0123ABC>`\n\n```\n<!here>\n```");
    expect(tokenTexts(host)).toEqual([]);
    expect(host.querySelector("p code")?.textContent).toBe("<@U0123ABC>");
    expect(host.querySelector("pre code")?.textContent).toBe("<!here>\n");
  });

  test("renders tokens inside callouts and links", () => {
    const host = render(
      "::: {.callout}\nOwner <@U0123ABC> [see <#C024BE91L>](https://example.com)\n:::"
    );
    const callout = host.querySelector<HTMLElement>("[data-callout]");
    expect(callout === null ? [] : tokenTexts(callout)).toEqual([
      "@Maya Chen",
      "#general",
    ]);
    expect(callout?.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com"
    );
  });

  test("escapes token labels and raw source", () => {
    const raw = `<@U0999|a "b" & 'c'>`;
    const host = render(raw);
    expect(tokenTexts(host)).toEqual([`@a "b" & 'c'`]);
    expect(
      host.querySelector<HTMLElement>("[data-slack-token]")?.dataset.slackToken
    ).toBe(raw);
  });
});

describe("read-only rendering of Slack canvas shapes", () => {
  test.each(
    shapes.map((shape) => [shape.name, shape.markdown] as const)
  )("%s renders callouts and tokens instead of source", (_, markdown) => {
    const host = render(markdown);
    const prose = [...host.querySelectorAll("p, li, td, th, blockquote")]
      .map((node) => node.textContent ?? "")
      .join("\n");
    expect(prose).not.toContain(":::");
    expect(prose).not.toMatch(TOKEN_SOURCE);
    expect(host.querySelectorAll("[data-callout]")).toHaveLength(
      markdown.match(CALLOUT_OPEN)?.length ?? 0
    );
    const code = [...host.querySelectorAll("code")]
      .map((node) => node.textContent ?? "")
      .join("");
    const tokens = markdown.match(TOKENS) ?? [];
    expect(host.querySelectorAll("[data-slack-token]")).toHaveLength(
      tokens.filter((token) => !code.includes(token)).length
    );
  });
});

describe("read-only rendering of real Slack canvases", () => {
  const real = (name: string) =>
    realCanvases.find((canvas) => canvas.name === name)?.markdown ?? "";

  test.each(
    realCanvases.map((canvas) => [canvas.name, canvas.markdown] as const)
  )("%s renders without Slack source leaking", (_, markdown) => {
    const host = render(markdown, FILES);
    const prose = [...host.querySelectorAll("p, li, td, th")]
      .map((node) => node.textContent ?? "")
      .join("\n");
    expect(prose).not.toContain(":::");
    expect(prose).not.toContain("slack_date:");
    expect(prose).not.toMatch(TOKEN_SOURCE);
    expect(host.querySelectorAll("img:not([src^='/v1/'])")).toHaveLength(0);
  });

  test("renders Slack dates as chips and keeps the bold colon after them", () => {
    const host = render(real("spec-callout-dates"));
    const callout = host.querySelector("[data-callout][data-kind=callout]");
    const date = callout?.querySelector("[data-slack-token]");
    expect(date?.textContent).toBe("27 October 2026");
    expect(
      [...(callout?.querySelectorAll("strong") ?? [])].map(
        (node) => node.textContent
      )
    ).toEqual(["Lantern", ":"]);
    expect(host.querySelectorAll("table")).toHaveLength(4);
  });

  test("renders column layouts with Slack images through the file proxy", () => {
    const host = render(real("roadmap-layout-images"), FILES);
    const layouts = host.querySelectorAll("[data-kind=layout]");
    expect(layouts).toHaveLength(2);
    const column = layouts[0]?.querySelector(":scope > [data-kind=column]");
    const link = column?.querySelector("a[data-slack-file]");
    expect(link?.getAttribute("href")).toBe(
      "/v1/chat/workspaces/W1/files/F0000000029?variant=full"
    );
    expect(link?.querySelector("img")?.getAttribute("src")).toBe(
      "/v1/chat/workspaces/W1/files/F0000000029?variant=thumb"
    );
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  test("leaves a Slack image as written without a workspace and keeps other images", () => {
    const markdown =
      "![a.png](https://example.slack.com/files/U1/F1/a.png) ![b](https://example.com/b.png)";
    expect(
      [...render(markdown).querySelectorAll("img")].map((node) =>
        node.getAttribute("src")
      )
    ).toEqual([
      "https://example.slack.com/files/U1/F1/a.png",
      "https://example.com/b.png",
    ]);
    expect(
      [...render(markdown, FILES).querySelectorAll("img")].map((node) =>
        node.getAttribute("src")
      )
    ).toEqual([
      "/v1/chat/workspaces/W1/files/F1?variant=thumb",
      "https://example.com/b.png",
    ]);
  });

  test("shows code spans with angle brackets literally", () => {
    const host = render("Routes follow `/v1/<resource>.<verb>`");
    expect(host.querySelector("code")?.textContent).toBe(
      "/v1/<resource>.<verb>"
    );
  });

  test("orphaned indented checklist items render as a list with mentions", () => {
    const host = render(
      [
        "## Agent Refactor",
        "",
        "        * [ ] <@U0123ABC> Find all auth logic",
        "        * [x] <@U0123ABC> auth qa",
        "",
        "```",
        "    * [ ] stays code",
        "```",
        "",
        "    plain indented text stays code",
      ].join("\n")
    );
    expect(host.querySelectorAll("li")).toHaveLength(2);
    expect(tokenTexts(host)).toEqual(["@Maya Chen", "@Maya Chen"]);
    expect(
      [...host.querySelectorAll("pre")].map((node) => node.textContent?.trim())
    ).toEqual(["* [ ] stays code", "plain indented text stays code"]);
  });
});
