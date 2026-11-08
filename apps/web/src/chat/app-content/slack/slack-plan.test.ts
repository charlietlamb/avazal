import { expect, test } from "bun:test";
import { coversText } from "../app-content";
import { slackBlocks } from "./slack-blocks";

const rich = (text: string) => ({
  type: "rich_text",
  elements: [{ type: "rich_text_section", elements: [{ type: "text", text }] }],
});
const task = {
  task_id: "read",
  title: "Read ~/repos/project/server/routes.ts",
  status: "complete",
  details: rich("First command\nSecond command"),
  output: rich("Two files checked"),
  sources: [{ type: "url", url: "https://example.com/result", text: "Result" }],
};

test("agent plans retain ordered tasks, statuses and expandable rich content instead of using flattened fallback", () => {
  const blocks = slackBlocks([
    {
      type: "plan",
      title: "Files: edited 2",
      tasks: [
        task,
        { task_id: "check", title: "Check types", status: "in_progress" },
      ],
    },
  ]);
  expect(blocks[0]).toMatchObject({
    kind: "plan",
    title: "Files: edited 2",
    tasks: [
      {
        id: "read",
        title: task.title,
        status: "complete",
        details: {
          blocks: [
            {
              _tag: "Section",
              inlines: [
                { _tag: "Text", text: "First command\nSecond command" },
              ],
            },
          ],
        },
        output: { blocks: [{ _tag: "Section" }] },
        sources: {
          blocks: [
            {
              _tag: "Section",
              inlines: [
                {
                  _tag: "Link",
                  url: "https://example.com/result",
                  text: "Result",
                },
              ],
            },
          ],
        },
      },
      { id: "check", status: "in_progress" },
    ],
  });
  expect(coversText(blocks)).toBe(true);
});
test("standalone task cards use the same task renderer; malformed tasks keep their fallback", () => {
  expect(slackBlocks([{ type: "task_card", ...task }])[0]).toMatchObject({
    kind: "task",
    task: { id: "read" },
  });
  expect(
    coversText(
      slackBlocks([
        {
          type: "plan",
          title: "Invalid",
          tasks: [{ title: "Missing status" }],
        },
      ])
    )
  ).toBe(false);
});
