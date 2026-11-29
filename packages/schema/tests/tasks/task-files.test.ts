import { expect, test } from "bun:test";
import { textSection } from "../../src/chat/messages/rich-text";
import {
  taskFileId,
  taskFileRef,
  withFileLinks,
  withoutTaskFile,
  withTaskFiles,
} from "../../src/tasks/task-files";
import { EMPTY_VALUE } from "../../src/tasks/tasks";

test("a file ref round-trips to its Slack file id", () => {
  expect(taskFileId(taskFileRef("F0ABC"))).toBe("F0ABC");
  expect(
    taskFileId({ kind: "message", url: taskFileRef("F0ABC").url, label: null })
  ).toBeNull();
});

test("adding files keeps existing ones once each, in order", () => {
  const first = withTaskFiles(undefined, ["F01", "F02"]);
  const again = withTaskFiles(first, ["F02", "F03"]);
  expect(again).toEqual({
    _tag: "Refs",
    refs: ["F01", "F02", "F03"].map(taskFileRef),
  });
});

test("removing the last file empties the field", () => {
  const one = withTaskFiles(undefined, ["F01"]);
  expect(withoutTaskFile(one, taskFileRef("F01").url)).toEqual(EMPTY_VALUE);
});

test("file links go after the existing Context, one per line", () => {
  const value = withFileLinks(
    { _tag: "Text", rich: textSection("Check the mockup") },
    [{ url: "https://acme.slack.com/files/U1/F01/shot.png", text: "shot.png" }]
  );
  expect(value).toEqual({
    _tag: "Text",
    rich: {
      blocks: [
        ...textSection("Check the mockup").blocks,
        {
          _tag: "Section",
          inlines: [
            {
              _tag: "Link",
              url: "https://acme.slack.com/files/U1/F01/shot.png",
              text: "shot.png",
            },
          ],
        },
      ],
    },
  });
});
