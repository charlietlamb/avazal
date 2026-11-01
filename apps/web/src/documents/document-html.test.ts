import { describe, expect, test } from "bun:test";
import shapes from "@avazal/slack/canvas-shapes";
import { Window } from "happy-dom";
import { documentMarkup } from "@/documents/document-html";
import type { SlackTokenLabels } from "@/documents/slack-tokens";

const NOW = new Date("2026-10-20T12:00:00Z");
const LABELS: SlackTokenLabels = {
  channel: (id) => (id === "C024BE91L" ? "general" : undefined),
  member: (id) => (id === "U0123ABC" ? "Maya Chen" : undefined),
};

const page = new Window().document;
const TOKEN_SOURCE = /<[@#!]|!\[\]\(/;
const CALLOUT_OPEN = /^::: \{\.callout\}$/gm;
const TOKENS = /<[@#!][^>\n]*>|!\[\]\([@#][A-Z0-9]+\)/g;

const render = (markdown: string) => {
  const host = page.createElement("div");
  host.innerHTML = documentMarkup(markdown, LABELS, NOW);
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
      '<div data-callout=""><p>Padded</p>\n</div>\n'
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
