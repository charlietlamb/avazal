import { expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  type ChoiceOption,
  ChoiceOptionId,
  DEFAULT_TASK_VIEW,
  type FieldValue,
  type Task,
  type TaskField,
  TaskFieldId,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type ChatDirectory,
  ChatDirectoryContext,
} from "@/components/chat/shell/chat-context";
import { TaskPaneFields } from "@/components/tasks/pane/task-pane-fields";
import {
  TasksContext,
  type TasksContextValue,
} from "@/components/tasks/tasks-context";
import { makeRng, type Rng } from "../../../../e2e/fuzz/rng";

const SEEDS = 200;
const LABELS = [
  "Not started",
  "In progress",
  "Waiting on legal sign-off from the procurement team",
  "🚧 Blocked · ブロック中",
  "Done",
] as const;
const NAMES = ["Status", "Labels", "Stage", "Reviewer", "Effort", "Ship"];
const ROLES = [null, null, "status", "priority", "assignee", "due"] as const;
const LABEL = /<dt[^>]*>(.*?)<\/dt>/;
const ROW = /data-design="todo-pane-field"[^>]*>(.*?)<\/dd>/g;
const CONTROL = /<button|<input|role="checkbox"/;
const MEMBER = ExternalId.make("U0KNOWN");

const directory = {
  emoji: new Map(),
  members: new Map(),
  now: new Date(2026, 10, 22, 12, 0),
} as unknown as ChatDirectory;

const optionsOf = (rng: Rng, prefix: string): readonly ChoiceOption[] =>
  LABELS.slice(0, rng.int(0, LABELS.length)).map((label, index) => ({
    id: ChoiceOptionId.make(`${prefix}${index}`),
    label,
    color: rng.chance(0.5) ? "blue" : null,
    group: null,
  }));

const typeOf = (rng: Rng, id: string): TaskField["type"] => {
  switch (rng.int(0, 4)) {
    case 0:
      return {
        _tag: "Choice",
        variant: rng.pick(["select", "status", "priority"] as const),
        multi: rng.chance(0.5),
        options: optionsOf(rng, id),
      };
    case 1:
      return { _tag: "Person", multi: rng.chance(0.5) };
    case 2:
      return { _tag: "Date" };
    case 3:
      return { _tag: "Number" };
    default:
      return { _tag: "Checkbox" };
  }
};

const randomValue = (rng: Rng, field: TaskField): FieldValue | undefined => {
  const { type } = field;
  if (rng.chance(0.25)) {
    return;
  }
  switch (type._tag) {
    case "Choice":
      return {
        _tag: "Choices",
        ids: [
          ...type.options
            .filter(() => rng.chance(0.4))
            .map((option) => option.id),
          ...(rng.chance(0.4) ? ["Col0GONE"] : []),
        ],
      };
    case "Person":
      return {
        _tag: "People",
        ids: rng.chance(0.3)
          ? []
          : [rng.pick([MEMBER, ExternalId.make("U0GONE")])],
      };
    case "Date":
      return { _tag: "Date", date: "2026-11-30" };
    case "Number":
      return rng.chance(0.2)
        ? { _tag: "Text", rich: { blocks: [] } }
        : { _tag: "Number", value: rng.int(0, 9) };
    default:
      return { _tag: "Checkbox", checked: rng.chance(0.5) };
  }
};

const schemaOf = (rng: Rng): readonly TaskField[] =>
  NAMES.filter(() => rng.chance(0.6)).map((name, index) => ({
    id: TaskFieldId.make(`F${index}`),
    name: rng.chance(0.2) ? `${name} for the enterprise rollout team` : name,
    type: typeOf(rng, `F${index}:`),
    role: rng.pick(ROLES),
    editable: rng.chance(0.7),
    system: false,
    origin: "source",
    sync: null,
  }));

const render = (fields: readonly TaskField[], task: Task) =>
  renderToStaticMarkup(
    <ChatDirectoryContext value={directory}>
      <TasksContext
        value={
          {
            attachFiles: () => Promise.resolve(),
            cells: fields,
            conversation: { workspaceId: "W0TEST" },
            doneField: undefined,
            editing: null,
            nameOf: () => "",
            people: [],
            save: () => undefined,
            setEditing: () => undefined,
            source: {
              capabilities: { create: false, comments: "none" },
              fields,
            } as unknown as TaskSource,
            today: "2026-11-22",
            view: DEFAULT_TASK_VIEW,
          } as unknown as TasksContextValue
        }
      >
        <TaskPaneFields task={task} />
      </TasksContext>
    </ChatDirectoryContext>
  );

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const holdsValue = (field: TaskField, value: FieldValue | undefined) => {
  const { type } = field;
  switch (value?._tag) {
    case "Choices":
      return (
        type._tag === "Choice" &&
        value.ids.some((id) => type.options.some((option) => option.id === id))
      );
    case "People":
      return type._tag === "Person" && value.ids.length > 0;
    case "Date":
    case "Number":
    case "Checkbox":
      return type._tag === value._tag;
    default:
      return false;
  }
};

test("the pane renders any list schema without fabricated or blank properties", () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rng = makeRng(seed * 104_729);
    const fields = schemaOf(rng);
    const values = Object.fromEntries(
      fields.flatMap((field) => {
        const value = randomValue(rng, field);
        return value === undefined ? [] : [[field.id, value] as const];
      })
    );
    const task = { id: ExternalId.make("Rec1"), values } as unknown as Task;
    const html = render(fields, task);
    const shown = text(html);
    const visible = fields.filter(
      (field) => field.editable || holdsValue(field, values[field.id])
    );
    const where = `seed ${seed}: ${JSON.stringify({ fields, values })}`;
    const rows = [...html.matchAll(ROW)].map(([, row = ""]) => ({
      name: text(LABEL.exec(row)?.[1] ?? "").trim(),
      row,
    }));
    expect(rows.map((each) => each.name).toSorted(), where).toEqual(
      visible.map((field) => field.name).toSorted()
    );
    for (const field of fields) {
      const value = values[field.id];
      if (field.type._tag !== "Choice") {
        continue;
      }
      const picked = value?._tag === "Choices" ? value.ids : [];
      for (const option of field.type.options) {
        if (!picked.includes(option.id) && option.label !== field.name) {
          const elsewhere = fields.some(
            (other) =>
              other !== field &&
              other.type._tag === "Choice" &&
              other.type.options.some(
                (each) =>
                  each.label === option.label &&
                  values[other.id]?._tag === "Choices"
              )
          );
          if (!elsewhere) {
            expect(shown, `${where}: unpicked ${option.label}`).not.toContain(
              option.label
            );
          }
        }
      }
    }
    expect(shown, where).not.toContain("Col0GONE");
    if (!fields.some((field) => field.name.startsWith("Status"))) {
      expect(shown, where).not.toContain("Status");
    }
    for (const { name, row } of rows) {
      const field = fields.find((each) => each.name === name);
      const lane = text(row.replace(LABEL, "")).trim();
      const checkbox = field?.type._tag === "Checkbox";
      expect(lane.length > 0 || checkbox, `${where}: blank ${row}`).toBe(true);
      expect(CONTROL.test(row), `${where}: control ${row}`).toBe(
        field?.editable === true
      );
    }
  }
});
