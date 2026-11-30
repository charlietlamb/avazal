import { describe, expect, test } from "bun:test";
import { fresherRows, type TaskRow, taskChanges } from "./task-changes";

const row = (patch: Partial<TaskRow> = {}): TaskRow => ({
  itemId: "Rec1",
  title: "Ship it",
  assigneeIds: [],
  creatorId: "U0ALICE",
  status: null,
  done: false,
  commentCount: 0,
  updatedAt: new Date(1000),
  ...patch,
});

const cases: readonly {
  readonly name: string;
  readonly before: readonly TaskRow[];
  readonly after: readonly TaskRow[];
  readonly expected: readonly [string, readonly string[]][];
}[] = [
  { name: "nothing changed", before: [row()], after: [row()], expected: [] },
  {
    name: "new assignee",
    before: [row({ assigneeIds: ["U0ALICE"] })],
    after: [row({ assigneeIds: ["U0ALICE", "U0BOB"] })],
    expected: [["assigned", ["U0BOB"]]],
  },
  {
    name: "assignee removed",
    before: [row({ assigneeIds: ["U0ALICE", "U0BOB"] })],
    after: [row({ assigneeIds: ["U0ALICE"] })],
    expected: [["edited", ["U0ALICE"]]],
  },
  {
    name: "completed",
    before: [row({ assigneeIds: ["U0BOB"] })],
    after: [row({ assigneeIds: ["U0BOB"], done: true })],
    expected: [["completed", ["U0BOB"]]],
  },
  {
    name: "status moved",
    before: [row({ status: "a" })],
    after: [row({ status: "b" })],
    expected: [["status", []]],
  },
  {
    name: "new comment",
    before: [row()],
    after: [row({ commentCount: 1 })],
    expected: [["commented", []]],
  },
  {
    name: "renamed",
    before: [row()],
    after: [row({ title: "Ship it now" })],
    expected: [["edited", []]],
  },
  {
    name: "other field edited",
    before: [row()],
    after: [row({ updatedAt: new Date(2000) })],
    expected: [["edited", []]],
  },
  {
    name: "assigned and completed",
    before: [row()],
    after: [row({ assigneeIds: ["U0BOB"], done: true })],
    expected: [
      ["assigned", ["U0BOB"]],
      ["completed", ["U0BOB"]],
    ],
  },
  {
    name: "new row with assignee",
    before: [],
    after: [row({ assigneeIds: ["U0BOB"] })],
    expected: [["assigned", ["U0BOB"]]],
  },
  {
    name: "new row without assignee",
    before: [],
    after: [row()],
    expected: [["edited", []]],
  },
  { name: "deleted row", before: [row()], after: [], expected: [] },
];

describe("taskChanges", () => {
  for (const { name, before, after, expected } of cases) {
    test(name, () => {
      const events = taskChanges("F0LIST", before, after, "U0ALICE");
      expect(
        events.map((event) =>
          event._tag === "task.changed"
            ? [event.change, event.assigneeIds]
            : null
        )
      ).toEqual(expected as never);
      for (const event of events) {
        expect(event).toMatchObject({
          fileId: "F0LIST",
          itemId: "Rec1",
          actorId: "U0ALICE",
          creatorId: "U0ALICE",
        });
      }
    });
  }
});

describe("fresherRows", () => {
  const stored = row({ done: true, updatedAt: new Date(2000) });

  test("a Slack read older than the stored edit keeps the edit", () => {
    expect(fresherRows([stored], [row({ updatedAt: new Date(1000) })])).toEqual(
      [stored]
    );
  });

  test("a Slack read as new as the stored row wins", () => {
    const read = row({ title: "Renamed", updatedAt: new Date(2000) });
    expect(fresherRows([stored], [read])).toEqual([read]);
  });

  test("rows only Slack has are taken and rows Slack dropped are not kept", () => {
    const added = row({ itemId: "Rec2" });
    expect(fresherRows([stored], [added])).toEqual([added]);
  });
});
