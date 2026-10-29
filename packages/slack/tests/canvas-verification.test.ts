import { expect, test } from "bun:test";
import { verifiesCanvas } from "../src/canvas-contract";

const snapshot = (markdown: string) => ({ title: "Plan", markdown });

test("accepts only the observed terminal prose newline removal", () => {
  expect(verifiesCanvas(snapshot("Café 👋"), snapshot("Café 👋\n"))).toBe(true);
  for (const body of [
    "",
    "Text\n",
    "Text ",
    "Text  ",
    "Text\\",
    "Text\t",
    "    code",
    "\tcode",
    "```ts\ncode\n```",
    "~~~\ncode\n~~~",
    "<br/>",
    "![alt](image)",
  ]) {
    expect(verifiesCanvas(snapshot(body), snapshot(`${body}\n`))).toBe(false);
    expect(verifiesCanvas(snapshot(body), snapshot(body))).toBe(true);
  }
  expect(verifiesCanvas(snapshot("Text\n"), snapshot("Text"))).toBe(false);
  expect(verifiesCanvas(snapshot("A B"), snapshot("A\nB\n"))).toBe(false);
  expect(verifiesCanvas(snapshot("A\nB"), snapshot("A\n\nB\n"))).toBe(false);
  expect(verifiesCanvas(snapshot("- item"), snapshot("* item\n"))).toBe(false);
  expect(
    verifiesCanvas({ title: "Changed", markdown: "Text" }, snapshot("Text\n"))
  ).toBe(false);
});
