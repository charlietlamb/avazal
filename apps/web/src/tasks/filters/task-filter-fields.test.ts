import { describe, expect, test } from "bun:test";
import { isComplete } from "@avazal/contracts/filters/filter";
import { launchTracker } from "@avazal/fixtures/chat-board-surfaces";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type TaskField,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { describeFilter } from "@avazal/ui/lib/table-toolbar/filter-labels";
import { boundChoices } from "@avazal/ui/lib/table-toolbar/filter-ops";
import { keysOf } from "@/tasks/filters/field-keys";
import { valueOptions } from "@/tasks/filters/filter-choices";
import {
  operatorsFor,
  taskDates,
  taskFilterField,
} from "@/tasks/filters/task-filter-fields";
import { slackShapeOf } from "@/tasks/views/list-views";

const source: TaskSource = {
  ref: {
    _tag: "SlackList",
    conversationId: ConversationId.make("chcv_design"),
    fileId: launchTracker.fileId,
  },
  title: launchTracker.title,
  fields: launchTracker.fields,
  tasks: launchTracker.tasks,
  members: [],
  link: null,
  capabilities: { create: true, comments: "link" },
  views: [],
  defaultView: null,
};

const field = (id: string): TaskField => {
  const found = source.fields.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No field ${id}`);
  }
  return found;
};

const nameOf = (id: string) => (id === "U0MAYA" ? "Maya Chen" : id);

const filterField = (id: string) => taskFilterField(field(id), source, nameOf);

const fieldOf = (type: TaskField["type"]) => ({ type }) as TaskField;

const dates = taskDates("2026-11-01");

describe("task filter fields", () => {
  test("operators are the ones Slack can save, per field kind", () => {
    expect(operatorsFor(fieldOf({ _tag: "Checkbox" }))).toEqual([
      "Is",
      "IsNot",
    ]);
    expect(operatorsFor(fieldOf({ _tag: "Date" }))).toEqual([
      "Before",
      "After",
      "Empty",
      "NotEmpty",
    ]);
    expect(operatorsFor(fieldOf({ _tag: "Text" }))).toEqual([
      "Contains",
      "Empty",
      "NotEmpty",
    ]);
  });

  test("choice fields offer values in option order, bounded by emptiness", () => {
    expect(
      filterField("ColPriority")
        .values("")
        .map((option) => option.label)
    ).toEqual(["High", "Medium", "Low"]);
    expect(
      boundChoices(filterField("ColPriority"), dates.today).map(
        (choice) => choice.label
      )
    ).toEqual(["is empty", "is not empty"]);
    expect(
      filterField("ColPriority")
        .values("med")
        .map((option) => option.label)
    ).toEqual(["Medium"]);
  });

  test("values carry how many loaded rows hold them", () => {
    const options = valueOptions(field("ColPriority"), source, nameOf);
    const counted = options.map((option) => option.count ?? 0);
    expect(counted.reduce((sum, count) => sum + count, 0)).toBe(
      source.tasks.filter(
        (task) =>
          keysOf(task.values.ColPriority, field("ColPriority"), nameOf).length >
          0
      ).length
    );
    expect(valueOptions(field("ColAssignee"), source, nameOf)[0]).toEqual({
      id: VIEWER,
      label: "me",
    });
  });

  test("checkboxes offer done states only; dates offer today bounds", () => {
    expect(
      filterField("ColDone")
        .values("")
        .map((option) => option.label)
    ).toEqual(["Not done", "Done"]);
    expect(boundChoices(filterField("ColDone"), dates.today)).toEqual([]);
    expect(boundChoices(filterField("ColDue"), dates.today)[0]?.op).toEqual({
      _tag: "Before",
      date: "2026-11-01",
    });
    expect(filterField("ColDone").hidden).toBe(true);
  });

  test("describes filters with resolved labels, every value named", () => {
    expect(
      describeFilter(
        {
          fieldId: "ColAssignee",
          op: { _tag: "Is", values: ["U0MAYA", "U0GONE"] },
        },
        filterField("ColAssignee"),
        dates
      )
    ).toBe("is Maya Chen, U0GONE");
  });

  test("a chip still being filled in is not saved to Slack", () => {
    const view = {
      ...DEFAULT_TASK_VIEW,
      filters: [
        { fieldId: "Pri", op: { _tag: "Is", values: [] } },
        { fieldId: "Ctx", op: { _tag: "Contains", text: " " } },
        { fieldId: "Due", op: { _tag: "Empty" } },
      ] as const,
    };
    expect(view.filters.filter(isComplete)).toHaveLength(1);
    expect(slackShapeOf(view).filters).toEqual([
      { fieldId: "Due", op: { _tag: "Empty" } },
    ]);
  });
});
