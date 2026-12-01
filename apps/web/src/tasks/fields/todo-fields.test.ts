import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  DEFAULT_TASK_VIEW,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import {
  choiceOf,
  deleteBlocked,
  deleteNotice,
  editOf,
  fieldAfter,
  hasChange,
  newTodoField,
  retypeBlocked,
  showInLabel,
  showInOf,
  slackSyncUnavailable,
  TODO_FIELD_CHOICES,
  type TodoTaskField,
  toggleShowIn,
  typeChange,
  withSharedVisibility,
} from "@/tasks/fields/todo-fields";
import type { ViewTab } from "@/tasks/views/list-views";

const tab = (id: string, label: string): ViewTab => ({
  id,
  label,
  preset: null,
  slack: null,
});

const TABS = [
  tab("@open", "Open"),
  tab("@done", "Completed"),
  tab("Sprint", "Sprint"),
];

const ESTIMATE: TodoTaskField = {
  id: "avz:00000000-0000-4000-8000-000000000001",
  name: "Estimate",
  type: { _tag: "Number" },
  role: null,
  editable: true,
  system: false,
  origin: "avazal",
  sync: null,
  visibility: { byDefault: true, views: {} },
  manageable: true,
};

const NUMBER = choiceOf(ESTIMATE.type);

const source = (values: readonly (number | null)[]) => ({
  tasks: values.map(
    (value, index): Task => ({
      id: ExternalId.make(`Rec${index}`),
      values:
        value === null ? {} : { [ESTIMATE.id]: { _tag: "Number", value } },
      createdAt: null,
      createdBy: null,
      updatedAt: null,
      comments: 0,
      position: null,
      viewPositions: {},
    })
  ),
});

describe("todo field choices", () => {
  test("a field's type maps back to the choice that made it", () => {
    expect(NUMBER.id).toBe("number");
    expect(
      choiceOf({ _tag: "Choice", variant: "select", multi: true, options: [] })
        .id
    ).toBe("multi_select");
    expect(choiceOf({ _tag: "Person", multi: true }).id).toBe("person");
  });

  test("a new field falls back to the type's name and starts select options", () => {
    const select = TODO_FIELD_CHOICES.find((entry) => entry.id === "select");
    expect(select && newTodoField("  ", select, "all")).toEqual({
      name: "Select",
      kind: "select",
      multi: false,
      options: ["Option 1", "Option 2"],
      showIn: "all",
    });
  });
});

describe("Show in", () => {
  test("unticking a view from All views keeps every other view", () => {
    expect(toggleShowIn("all", "@done", TABS)).toEqual(["@open", "Sprint"]);
  });

  test("the last ticked view stays ticked", () => {
    expect(toggleShowIn(["Sprint"], "Sprint", TABS)).toEqual(["Sprint"]);
  });

  test("labels name the picked views in tab order", () => {
    expect(showInLabel(["Sprint", "@open"], TABS)).toBe("Open, Sprint");
    expect(showInLabel("all", TABS)).toBe("All views");
  });

  test("a field reads as All views only while it shows in every view", () => {
    expect(showInOf({ byDefault: true, views: {} }, TABS)).toBe("all");
    expect(
      showInOf({ byDefault: true, views: { "@done": false } }, TABS)
    ).toEqual(["@open", "Sprint"]);
    expect(
      showInOf({ byDefault: false, views: { Sprint: true } }, TABS)
    ).toEqual(["Sprint"]);
  });
});

describe("editing a field", () => {
  test("an unchanged form saves nothing", () => {
    expect(
      editOf(
        ESTIMATE,
        { choice: NUMBER, name: "Estimate", showIn: "all" },
        TABS
      )
    ).toEqual({ patch: {}, views: [] });
  });

  test("restricting views turns the default off and writes every view", () => {
    const change = editOf(
      ESTIMATE,
      { choice: NUMBER, name: " Points ", showIn: ["Sprint"] },
      TABS
    );
    expect(change).toEqual({
      patch: { name: "Points", defaultVisible: false },
      views: [
        { viewId: "@open", visible: false },
        { viewId: "@done", visible: false },
        { viewId: "Sprint", visible: true },
      ],
    });
    expect(fieldAfter(ESTIMATE, change)).toMatchObject({
      name: "Points",
      visibility: {
        byDefault: false,
        views: { "@open": false, "@done": false, Sprint: true },
      },
    });
  });
});

describe("shared visibility", () => {
  const sprintOnly: TaskField = {
    ...ESTIMATE,
    visibility: { byDefault: false, views: { Sprint: true } },
  };

  test("a field restricted to picked views stays hidden in a new view", () => {
    expect(
      withSharedVisibility(DEFAULT_TASK_VIEW, [sprintOnly], "View0NEW").hidden
    ).toEqual([ESTIMATE.id]);
    expect(
      withSharedVisibility(
        { ...DEFAULT_TASK_VIEW, hidden: [ESTIMATE.id, "Context"] },
        [sprintOnly],
        "Sprint"
      ).hidden
    ).toEqual(["Context"]);
  });
});

describe("permissions and copy", () => {
  test("only the creator deletes or changes the type", () => {
    const theirs = { ...ESTIMATE, manageable: false };
    expect(deleteBlocked(ESTIMATE)).toBeNull();
    expect(deleteBlocked(theirs)).toBe(
      "Only the field's creator can delete it"
    );
    expect(retypeBlocked(source([]), theirs)).toBe(
      "Only the field's creator can change its type"
    );
  });

  test("the type changes only while the field is empty", () => {
    expect(retypeBlocked(source([null]), ESTIMATE)).toBeNull();
    expect(retypeBlocked(source([3]), ESTIMATE)).toBe(
      "Clear the field's values to change its type"
    );
  });

  test("the delete notice counts values", () => {
    expect(deleteNotice(6)).toBe(
      "Removes the field and its 6 values from every view, for everyone. It's only in Avazal, so Slack isn't touched. This can't be undone."
    );
    expect(deleteNotice(0)).toStartWith("Removes the field from every view");
  });

  test("Slack sync explains why it is off", () => {
    expect(slackSyncUnavailable("number", false).reason).toBe(
      "Slack adds columns only in the desktop app"
    );
    expect(slackSyncUnavailable("number", true)).toEqual({
      value: "Text only",
      reason: "Slack sync supports text fields for now",
    });
  });
});

describe("changing a field's type", () => {
  const SIZES = [
    { id: "opt1", label: "Small", color: null, group: null },
    { id: "opt2", label: "Large", color: null, group: null },
  ];
  const SIZE = {
    _tag: "Choice",
    variant: "select",
    multi: false,
    options: SIZES,
  } as const;
  const MULTI = choiceOf({ ...SIZE, multi: true });

  test("a select keeps its options when it becomes multi-select", () => {
    expect(typeChange(MULTI, SIZE).patch.type).toEqual({
      ...SIZE,
      multi: true,
    });
  });

  test("a number becoming a select starts with the starter options", () => {
    expect(typeChange(MULTI, ESTIMATE.type).patch.type).toMatchObject({
      _tag: "Choice",
      multi: true,
      options: [{ label: "Option 1" }, { label: "Option 2" }],
    });
  });

  test("an unchanged form is not a change", () => {
    expect(hasChange({ patch: {}, views: [] })).toBe(false);
    expect(hasChange({ patch: { name: "Points" }, views: [] })).toBe(true);
  });
});
