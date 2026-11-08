import { expect, test } from "bun:test";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { AppTask } from "./app-content";
import { taskPresentation } from "./task-presentation";

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});
const task = (title: string, details: RichText | null = null): AppTask => ({
  id: "test",
  title,
  details,
  status: "complete",
  output: null,
  sources: { blocks: [] },
});

test("command summaries retain exact multiline content for reading and copying", () => {
  const command =
    "cd ~/repo && cat \"a b.ts\"\nprintf '<script> & $HOME'\n" +
    "dependency/".repeat(200);
  const result = taskPresentation(task("$ cd ~/repo…", text(command)));
  expect(result.title).toBe("Run command");
  expect(result.details?.blocks[0]?._tag).toBe("Code");
  expect(plainText(result.details ?? { blocks: [] })).toBe(command);
});

test("commands without details keep the full original command", () => {
  const result = taskPresentation(task("$ echo hello"));
  expect(plainText(result.details ?? { blocks: [] })).toBe("echo hello");
});

test("file summaries retain full paths and existing rich descriptions", () => {
  const path = `~/repos/avazal/node_modules/${"nested/".repeat(100)}index.ts`;
  const details: RichText = {
    blocks: [
      {
        _tag: "Section",
        inlines: [{ _tag: "Link", url: "https://example.com" }],
      },
    ],
  };
  const result = taskPresentation(task(`Read ${path}`, details));
  expect(result.title).toBe("Read index.ts");
  expect(result.details?.blocks).toHaveLength(2);
  expect(result.details?.blocks[1]).toEqual(details.blocks[0]);
  expect(plainText(result.details ?? { blocks: [] })).toContain(path);
  expect(taskPresentation(task("Review the proposal", details)).details).toBe(
    details
  );
  expect(taskPresentation(task("$ command", details)).details).toBe(details);
});
