import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { TaskField } from "@avazal/schema/tasks/tasks";
import { blankMessage } from "@/chat/messages/blank-message";
import type { TaskActivityChange } from "@/components/tasks/comments/use-task-activity";
import { pageEvents } from "@/components/tasks/page/page-timeline";

const field = { id: "due", name: "Due date" } as TaskField;
const change = (id: string, minute: number, name = "Charlie Lamb") =>
  ({
    id,
    at: new Date(Date.UTC(2026, 11, 3, 9, minute)),
    actor: { name, image: null },
    fieldId: field.id,
    field,
    before: { _tag: "Empty" },
    after: { _tag: "Empty" },
  }) as TaskActivityChange;
const comment = blankMessage({
  conversationId: ConversationId.make("chcv_page"),
  id: ExternalId.make("comment-1"),
  author: { _tag: "Unknown" },
  sentAt: new Date(Date.UTC(2026, 11, 3, 9, 20)),
  content: { blocks: [] },
});

const shape = (entries: Parameters<typeof pageEvents>[0]) =>
  pageEvents(entries).map((event) =>
    event.kind === "comment"
      ? "comment"
      : event.changes.map((entry) => entry.id).join("+")
  );

test("one person's edits within five minutes read as one event", () => {
  expect(shape([change("a", 0), change("b", 4), change("c", 6)])).toEqual([
    "a+b",
    "c",
  ]);
});

test("another person or a comment starts a new event", () => {
  expect(
    shape([change("a", 0), change("b", 1, "Ayush"), comment, change("c", 21)])
  ).toEqual(["a", "b", "comment", "c"]);
});
