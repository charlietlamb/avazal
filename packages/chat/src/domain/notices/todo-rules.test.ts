import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskChange } from "@avazal/schema/tasks/task-change";
import { type TaskChanged, todoNoticeKind, todoNoticeText } from "./todo-rules";

const ME = ExternalId.make("U0ME");
const x = ExternalId.make;

const changed = (
  change: TaskChange,
  overrides: Partial<TaskChanged> = {}
): TaskChanged => ({
  _tag: "task.changed",
  fileId: x("F0LIST"),
  itemId: x("Rec0"),
  change,
  actorId: x("U0PRIYA"),
  assigneeIds: [],
  creatorId: null,
  ...overrides,
});

const mine = { assigneeIds: [ME] };

describe("todoNoticeKind", () => {
  test.each([
    ["assigned to me", changed("assigned", mine), false, "todoAssigned"],
    [
      "assigned to someone else on my list",
      changed("assigned", { assigneeIds: [x("U0BOB")] }),
      true,
      "todoOther",
    ],
    [
      "assigned to someone else elsewhere",
      changed("assigned", { assigneeIds: [x("U0BOB")] }),
      false,
      null,
    ],
    ["my todo completed", changed("completed", mine), false, "todoStatus"],
    [
      "my todo changed status",
      changed("status", { creatorId: ME }),
      false,
      "todoStatus",
    ],
    ["comment on my todo", changed("commented", mine), false, "todoComment"],
    ["my todo edited", changed("edited", mine), false, "todoOther"],
    ["someone else's todo on my list", changed("completed"), true, "todoOther"],
    ["someone else's todo elsewhere", changed("completed"), false, null],
    ["my own edit", changed("assigned", { ...mine, actorId: ME }), true, null],
  ] as const)("%s", (_, change, onMyList, expected) => {
    expect(todoNoticeKind(change, ME, onMyList)).toBe(expected);
  });
});

describe("todoNoticeText", () => {
  test("names the actor and the todo", () => {
    const base = { actor: "Priya", listTitle: "Launch", title: "Fix sync" };
    expect(
      todoNoticeText({ ...base, change: "assigned", kind: "todoAssigned" })
    ).toEqual({ title: "Priya assigned you", body: "Fix sync · Launch" });
    expect(
      todoNoticeText({ ...base, change: "completed", kind: "todoStatus" })
    ).toEqual({ title: "Priya completed a todo", body: "Fix sync · Launch" });
  });
});
