import { describe, expect, test } from "bun:test";
import { richEditingIssue } from "@/documents/markdown/markdown-profile";

describe("rich Markdown editing", () => {
  test.each([
    "---\ntitle: Keep\n---",
    "+ + +\n".replaceAll(" ", ""),
    "<!-- keep -->",
    "<details>keep</details>",
    "Hello <@U123> <!foo>",
    "<!DOCTYPE html>",
    "[^note]: keep",
    "$$\nx^2\n$$",
    ":::note\nkeep",
    "keep\n:::",
    "::: {.callout}\nopen\n:::\n:::",
    "::: {.callout}\n::: {.callout}\ninner\n:::",
    "::: {.callout}\n<!-- keep -->\n:::",
  ])("preserves unsupported source by refusing rich editing: %s", (markdown) => {
    expect(richEditingIssue(markdown)).not.toBeNull();
  });
  test.each([
    "# Hi\n\n**bold**",
    "- [ ] Task",
    "```ts\nconst x = 1;\n```",
    "مرحبا 中文 👩🏽‍💻",
    "| A | B |\n| --- | --- |\n| 1 | 2 |",
    "Hello <@U123> and <@U123|maya>",
    "See <#C024BE91L> and <#C024BE91L|general>",
    "<!here> <!channel> <!everyone> <!subteam^S0614TZR7|@design>",
    "As of <!date^1792922400^{date_short}|26 Oct>, of the 105 paid",
    "::: {.callout}\nUpdated : contracts aren't stored\n:::",
    "::: {.callout}\n\n- one\n\n:::\n\n:::note\n<@U1>\n:::",
    "```md\n:::\n```",
    "Routes follow `/v1/<resource>.<verb>`",
    "```\n<div>literal</div>\n```",
    "**Updated** ![](slack_date:2026-10-27)**:** text",
    "::: {.layout}\n::: {.column}\n![image.png](https://example.slack.com/files/U1/F1/image.png)\n:::\n:::",
  ])("accepts the tested editable profile: %s", (markdown) => {
    expect(richEditingIssue(markdown)).toBeNull();
  });
});
