import { describe, expect, test } from "bun:test";
import { ListViewId, VIEWER } from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { toListViews } from "../../src/mapping/lists/list-views";
import { toTask } from "../../src/mapping/tasks/tasks";
import { SlackListItem, SurfaceFile } from "../../src/schemas/surfaces";
import real from "../fixtures/list-views.json";

const decodeFile = Schema.decodeUnknownSync(SurfaceFile);
const metaOf = (list_metadata: unknown) =>
  decodeFile({ id: "F1", list_metadata }).list_metadata;

const bug = toListViews(metaOf(real.bugTracker));
const todo = toListViews(metaOf(real.untitledTodo));
const view = (name: string) => {
  const found = [...bug.views, ...todo.views].find(
    (entry) => entry.name === name
  );
  if (found === undefined) {
    throw new Error(`No ${name} view`);
  }
  return found;
};

describe("Slack list views", () => {
  test("skip record views and keep Slack's position order", () => {
    expect(bug.views.map((entry) => [entry.name, entry.kind])).toEqual([
      ["All items", "table"],
      ["By status", "board"],
      ["Triage new bugs", "table"],
      ["Assigned to me", "table"],
    ]);
    expect(bug.defaultView).toBe(ListViewId.make("View0EXAMPLE036"));
  });

  test("read presets from the default view key", () => {
    expect(todo.views.map((entry) => [entry.name, entry.preset])).toEqual([
      ["All items", "all"],
      ["Incomplete items", "open"],
      ["Completed items", "completed"],
    ]);
    expect(view("Incomplete items").showCompleted).toBe(false);
    expect(todo.defaultView).toBeNull();
  });

  test("carry filters, sorts, grouping and the viewer", () => {
    expect(view("Triage new bugs")).toMatchObject({
      filters: [
        {
          fieldId: "Col0EXAMPLE007",
          op: { _tag: "Is", values: ["Opt0EXAMPLE022"] },
        },
      ],
      sorts: [{ fieldId: "Col0EXAMPLE010", direction: "asc" }],
      showCompleted: false,
      groupBy: null,
    });
    expect(view("Assigned to me").filters).toEqual([
      { fieldId: "Col0EXAMPLE009", op: { _tag: "Is", values: [VIEWER] } },
    ]);
    expect(view("By status").groupBy).toBe("Col0EXAMPLE007");
  });

  test("order columns by position and keep hidden ones", () => {
    const { views } = toListViews(
      metaOf({
        views: [
          {
            id: ListViewId.make("V1"),
            name: "Mine",
            type: "table",
            position: "2",
            columns: [
              { id: "ColB", visible: true, position: "5000000002" },
              { id: "ColA", visible: false, position: "5000000001" },
              { id: "ColC", visible: true, position: "4000000000" },
            ],
            filters: [
              {
                column_id: "ColA",
                operator: "is_empty",
                values: [],
              },
            ],
          },
          { id: "V0", type: "table", position: "1", columns: [] },
        ],
      })
    );
    expect(views.map((entry) => entry.id)).toEqual([
      ListViewId.make("V0"),
      ListViewId.make("V1"),
    ]);
    expect(views[1]?.columns).toEqual([
      { fieldId: "ColC", visible: true },
      { fieldId: "ColA", visible: false },
      { fieldId: "ColB", visible: true },
    ]);
    expect(views[1]?.filters).toEqual([
      { fieldId: "ColA", op: { _tag: "Empty" } },
    ]);
  });

  test("drop a malformed view without losing the list", () => {
    const meta = metaOf({
      default_view: "Gone",
      views: [{ id: 7 }, { id: "V1", type: "table", name: "Kept" }, null],
    });
    expect(toListViews(meta)).toEqual({
      views: [
        {
          id: ListViewId.make("V1"),
          name: "Kept",
          kind: "table",
          preset: null,
          columns: [],
          filters: [],
          sorts: [],
          groupBy: null,
          showCompleted: true,
        },
      ],
      defaultView: null,
    });
    expect(toListViews(metaOf({}))).toEqual({ views: [], defaultView: null });
  });
});

describe("Slack list item positions", () => {
  const decodeItem = Schema.decodeUnknownSync(SlackListItem);

  test("read numeric string positions from records", () => {
    const tasks = real.bugTrackerRecords.map((record) =>
      toTask([], decodeItem({ ...record, fields: [] }))
    );
    expect(tasks.map((task) => task.position)).toEqual([
      1_793_567_472, 1_793_567_475, 1_793_567_471, 1_793_567_470, 1_793_567_474,
      1_793_567_473,
    ]);
  });

  test("tolerate missing or garbled positions", () => {
    const task = toTask(
      [],
      decodeItem({
        id: "Rec1",
        fields: [],
        position: "soon",
        view_positions: { V1: "12", V2: "x", V3: 4 },
      })
    );
    expect(task.position).toBeNull();
    expect(task.viewPositions).toEqual({ V1: 12, V3: 4 });
    const bare = toTask([], decodeItem({ id: "Rec2", fields: [] }));
    expect([bare.position, bare.viewPositions]).toEqual([null, {}]);
  });
});
