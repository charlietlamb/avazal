import { expect, test } from "bun:test";
import { verifiesCanvas } from "../../src/canvas/canvas-contract";

const snapshot = (markdown: string) => ({ title: "Plan", markdown });

test("accepts Slack formatting normalization without changing the document structure", () => {
  for (const [local, remote] of [
    ["Café 👋\n", "Café 👋"],
    ["Before\n\n***\n\n\n\nAfter\n", "Before\n\n---\n\nAfter"],
    ["* item\n", "- item"],
    ["* [x] done\n\n\n\nNext\n", "- [x] done\n\nNext"],
    ["**bold** and *italic*\n", "__bold__ and _italic_"],
    ["", ""],
    ["~~~\ncode\n~~~\n", "```\ncode\n```"],
    ["> quoted\n", "> quoted"],
    ["A  \nB", "A\nB"],
    ["A\\\nB", "A\nB"],
    ["> one\\\n> two", "> one\n> two"],
    [
      "![tiny.png](https://example.slack.com/files/U1/F1/tiny.png)",
      "![](https://example.slack.com/files/U1/F1/tiny.png)",
    ],
    ["a &lt; b", "a < b"],
    ["<https://avazal.com>", "[https://avazal.com](https://avazal.com)"],
  ]) {
    expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(true);
  }
});

test("does not hide content, formatting, checkbox or structural changes", () => {
  for (const [local, remote] of [
    ["A\nB\n", "A B"],
    ["A\n\nB\n", "A\nB"],
    ["A\nB", "A\\\nB\n\nC"],
    ["* [ ] todo", "* [x] todo"],
    ["## Heading", "# Heading"],
    ["**bold**", "bold"],
    ["[link](https://a.com)", "[link](https://b.com)"],
    ["* one\n  * two", "* one\n* two"],
    ["1. one", "2. one"],
    ["Before\n\n---\n\nAfter", "Before\n\nAfter"],
    ["Before\n\nAfter", "Before\n\nAfter\n\nNew remote edit"],
    ["    code", "code"],
    ["| A | B |\n| - | - |\n| 1 | 2 |", "| A | B |\n| - | - |\n| 2 | 1 |"],
    ["```\nconst a = 1;\n```", "```\nconst a = 2;\n```"],
    ["> quoted", "quoted"],
    ["a > b", "a > b\n\nc"],
    ["![alt](image)\n", "![alt](image)"],
  ]) {
    expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(false);
    expect(verifiesCanvas(snapshot(local), snapshot(local))).toBe(true);
  }
  expect(
    verifiesCanvas({ title: "Changed", markdown: "Text" }, snapshot("Text"))
  ).toBe(false);
});

test("128 formatting variants retain all blocks and reject a changed checkbox", () => {
  for (let index = 0; index < 128; index++) {
    const gap = "\n".repeat(2 + (index % 7));
    const local = `## Café ${index}${gap}***${gap}* [x] Keep ${index}\n`;
    const remote = `## Café ${index}\n\n---\n\n- [x] Keep ${index}`;
    expect(verifiesCanvas(snapshot(remote), snapshot(local))).toBe(true);
    expect(
      verifiesCanvas(snapshot(remote.replace("[x]", "[ ]")), snapshot(local))
    ).toBe(false);
  }
});
