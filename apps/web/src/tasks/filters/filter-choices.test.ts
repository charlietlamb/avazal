import { describe, expect, test } from "bun:test";
import { launchTracker } from "@avazal/fixtures/chat-board-surfaces";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  type TaskField,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { keysOf } from "@/tasks/filters/field-keys";
import {
  boundChoices,
  describeFilter,
  valueOptions,
} from "@/tasks/filters/filter-choices";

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

describe("filter choices", () => {
  test("choice fields offer values in option order, bounded by emptiness", () => {
    expect(
      valueOptions(field("ColPriority"), source, nameOf).map(
        (option) => option.label
      )
    ).toEqual(["High", "Medium", "Low"]);
    expect(
      boundChoices(field("ColPriority"), "2026-11-01").map(
        (choice) => choice.label
      )
    ).toEqual(["is empty", "is not empty"]);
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
      valueOptions(field("ColDone"), source, nameOf).map(
        (option) => option.label
      )
    ).toEqual(["Not done", "Done"]);
    expect(boundChoices(field("ColDone"), "2026-11-01")).toEqual([]);
    expect(boundChoices(field("ColDue"), "2026-11-01")[0]?.op).toEqual({
      _tag: "Before",
      date: "2026-11-01",
    });
  });

  test("describes active filters with resolved labels", () => {
    expect(
      describeFilter(
        { fieldId: "ColAssignee", op: { _tag: "Is", values: ["U0MAYA"] } },
        field("ColAssignee"),
        source,
        "2026-11-01",
        nameOf
      )
    ).toBe("is Maya Chen");
  });

  test("names every value of a multi-value filter", () => {
    expect(
      describeFilter(
        {
          fieldId: "ColAssignee",
          op: { _tag: "Is", values: ["U0MAYA", "U0GONE"] },
        },
        field("ColAssignee"),
        source,
        "2026-11-01",
        nameOf
      )
    ).toBe("is Maya Chen, U0GONE");
  });
});
