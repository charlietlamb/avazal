import { describe, expect, test } from "bun:test";
import { launchTracker } from "@avazal/fixtures/chat-board-surfaces";
import { type TaskSource, VIEWER } from "@avazal/schema/tasks/tasks";
import { toggleValue } from "@avazal/ui/lib/table-toolbar/filter-ops";
import {
  taskFilterField,
  taskFilterFields,
} from "@/tasks/filters/task-filter-fields";

const source = {
  ...launchTracker,
  tasks: launchTracker.tasks,
} as unknown as TaskSource;
const field = launchTracker.fields.find((entry) => entry.id === "ColAssignee");
if (field === undefined) {
  throw new Error("Assignee fixture missing");
}
const nameOf = () => "Maya Chen";

const options = (me: string | null, selected: readonly string[] = []) =>
  taskFilterField(field, source, nameOf, me, selected);

describe("self person filter", () => {
  test("one identity-based self row keeps its count and dynamic viewer value", () => {
    const values = options("U0MAYA").values("");
    expect(values.some((value) => value.id === "U0MAYA")).toBe(false);
    expect(values[0]).toEqual({
      id: VIEWER,
      label: "Maya Chen (me)",
      count: 2,
    });
    expect(
      values.filter((value) => value.label === "Maya Chen").length
    ).toBeGreaterThan(0);
    expect(options("U0MAYA").values("maya")).toContainEqual(values[0]);
    expect(options("U0MAYA").values("me")).toContainEqual(values[0]);
    expect(options("U0MAYA").valueLabel(VIEWER)).toBe("me");
  });

  test("saved explicit self IDs retain selection and their original label", () => {
    const saved = options("U0MAYA", ["U0MAYA"]);
    expect(saved.values("")[0]?.id).toBe("U0MAYA");
    expect(saved.values("").some((value) => value.id === VIEWER)).toBe(false);
    expect(saved.valueLabel("U0MAYA")).toBe("Maya Chen");
    expect(options("U0MAYA", [VIEWER]).values("")[0]?.id).toBe(VIEWER);
  });

  for (const tag of ["Is", "IsNot"] as const) {
    test(`saved ${tag} filters keep the explicit self option selected`, () => {
      const filters = [
        { fieldId: field.id, op: { _tag: tag, values: ["U0MAYA"] } },
      ];
      const fields = taskFilterFields(source, nameOf, "U0MAYA", filters);
      const saved = fields.find((entry) => entry.id === field.id);
      expect(saved?.values("")[0]?.id).toBe("U0MAYA");
      expect(filters[0]?.op.values).toEqual(["U0MAYA"]);
    });
  }

  for (const tag of ["Is", "IsNot"] as const) {
    test(`one click clears both saved self aliases for ${tag}`, () => {
      const op = { _tag: tag, values: [VIEWER, "U0MAYA", "U0OTHER"] };
      const self = options("U0MAYA", op.values).values("")[0];
      if (self === undefined) {
        throw new Error("Self option missing");
      }
      expect(toggleValue(op, self.id, self.aliases)).toEqual({
        _tag: tag,
        values: ["U0OTHER"],
      });
      expect(op.values).toEqual([VIEWER, "U0MAYA", "U0OTHER"]);
    });
  }

  test("unknown viewer does not hide any person and absent viewer stays selectable", () => {
    expect(options(null).values("")[0]).toEqual({ id: VIEWER, label: "me" });
    expect(
      options(null)
        .values("")
        .some((value) => value.id === "U0MAYA")
    ).toBe(true);
    expect(options("U0ABSENT").values("")[0]).toEqual({
      id: VIEWER,
      label: "Maya Chen (me)",
    });
    expect(options("U0ABSENT", ["U0ABSENT"]).valueLabel("U0ABSENT")).toBe(
      "Maya Chen"
    );
  });
});
