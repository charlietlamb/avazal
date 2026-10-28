import { describe, expect, test } from "bun:test";
import { richEditingIssue } from "@/documents/markdown-profile";

describe("rich Markdown editing", () => {
  test.each([
    "---\ntitle: Keep\n---",
    "+ + +\n".replaceAll(" ", ""),
    "<!-- keep -->",
    "<details>keep</details>",
    "Hello <@U123>",
    "[^note]: keep",
    ":::note\nkeep",
  ])("preserves unsupported source by refusing rich editing: %s", (markdown) => {
    expect(richEditingIssue(markdown)).not.toBeNull();
  });
  test.each([
    "# Hi\n\n**bold**",
    "- [ ] Task",
    "```ts\nconst x = 1;\n```",
    "مرحبا 中文 👩🏽‍💻",
    "| A | B |\n| --- | --- |\n| 1 | 2 |",
  ])("accepts the tested editable profile: %s", (markdown) => {
    expect(richEditingIssue(markdown)).toBeNull();
  });
});
