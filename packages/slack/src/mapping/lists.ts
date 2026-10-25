import { ExternalId } from "@avazal/schema/chat-ids";
import type {
  ListCell,
  ListColumn,
  ListColumnKind,
  ListItem,
} from "@avazal/schema/chat-lists";
import type {
  SlackListColumn,
  SlackListField,
  SlackListItem,
} from "../schemas/surfaces";
import { toIds } from "./ids";

interface ColumnReading {
  readonly editable: boolean;
  readonly kind: ListColumnKind;
}

const COLUMN_KINDS: Readonly<Record<string, ColumnReading>> = {
  text: { kind: "text", editable: true },
  rich_text: { kind: "text", editable: true },
  select: { kind: "select", editable: true },
  user: { kind: "person", editable: true },
  todo_assignee: { kind: "person", editable: true },
  created_by: { kind: "person", editable: false },
  last_edited_by: { kind: "person", editable: false },
  date: { kind: "date", editable: true },
  todo_due_date: { kind: "date", editable: true },
  created_time: { kind: "date", editable: false },
  last_edited_time: { kind: "date", editable: false },
  number: { kind: "number", editable: true },
  rating: { kind: "number", editable: false },
  checkbox: { kind: "checkbox", editable: true },
  todo_completed: { kind: "checkbox", editable: true },
};

const OTHER: ColumnReading = { kind: "other", editable: false };

const DAY = /^\d{4}-\d{2}-\d{2}/;

export const toListColumn = (column: SlackListColumn): ListColumn => {
  const reading = COLUMN_KINDS[column.type] ?? OTHER;
  return {
    id: column.id,
    name: column.name ?? column.key ?? column.id,
    kind: reading.kind,
    primary: column.is_primary_column === true,
    editable: reading.editable,
    options: (column.options?.choices ?? []).map((choice) => ({
      id: choice.value,
      label: choice.label ?? choice.value,
      color: choice.color ?? null,
    })),
  };
};

const EMPTY: ListCell = { _tag: "Empty" };

const dayOf = (value: string | undefined) => {
  const match = value === undefined ? null : DAY.exec(value);
  return match === null ? null : match[0];
};

const textOf = (field: SlackListField) => {
  if (field.text !== undefined) {
    return field.text;
  }
  return typeof field.value === "string" ? field.value : "";
};

const numberOf = (field: SlackListField) => {
  const value = field.number?.[0] ?? field.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const cellOf = (kind: ListColumnKind, field: SlackListField): ListCell => {
  switch (kind) {
    case "text":
    case "other": {
      const text = textOf(field);
      return text === "" ? EMPTY : { _tag: "Text", text };
    }
    case "select":
      return field.select === undefined || field.select.length === 0
        ? EMPTY
        : { _tag: "Select", optionIds: field.select };
    case "person": {
      const memberIds = toIds(
        field.user ?? (typeof field.value === "string" ? [field.value] : [])
      );
      return memberIds.length === 0 ? EMPTY : { _tag: "Person", memberIds };
    }
    case "date": {
      const date = dayOf(
        field.date?.[0] ??
          (typeof field.value === "string" ? field.value : undefined)
      );
      return date === null ? EMPTY : { _tag: "Date", date };
    }
    case "number": {
      const value = numberOf(field);
      return value === null ? EMPTY : { _tag: "Number", value };
    }
    case "checkbox":
      return {
        _tag: "Checkbox",
        checked: field.checkbox ?? field.value === true,
      };
    default:
      return EMPTY;
  }
};

export const toListItem = (
  columns: readonly ListColumn[],
  item: SlackListItem
): ListItem => {
  const byColumn = new Map(
    item.fields.map((field) => [field.column_id, field])
  );
  return {
    id: ExternalId.make(item.id),
    cells: Object.fromEntries(
      columns.map((column) => {
        const field = byColumn.get(column.id);
        return [
          column.id,
          field === undefined ? EMPTY : cellOf(column.kind, field),
        ];
      })
    ),
  };
};

const richText = (text: string) => [
  {
    type: "rich_text",
    elements: [
      { type: "rich_text_section", elements: [{ type: "text", text }] },
    ],
  },
];

const EMPTY_VALUES: Readonly<Record<ListColumnKind, unknown>> = {
  text: richText(""),
  other: null,
  comments: null,
  select: [],
  person: [],
  date: [],
  number: [],
  checkbox: false,
};

const VALUE_KEYS: Readonly<Record<ListColumnKind, string | null>> = {
  text: "rich_text",
  select: "select",
  person: "user",
  date: "date",
  number: "number",
  checkbox: "checkbox",
  comments: null,
  other: null,
};

const CELL_KINDS: Readonly<Record<ListCell["_tag"], ListColumnKind | null>> = {
  Text: "text",
  Select: "select",
  Person: "person",
  Date: "date",
  Number: "number",
  Checkbox: "checkbox",
  Comments: "comments",
  Empty: null,
};

const cellValue = (cell: ListCell): unknown => {
  switch (cell._tag) {
    case "Text":
      return richText(cell.text);
    case "Select":
      return cell.optionIds;
    case "Person":
      return cell.memberIds;
    case "Date":
      return [cell.date];
    case "Number":
      return [cell.value];
    case "Checkbox":
      return cell.checked;
    default:
      return null;
  }
};

export type CellPlan =
  | { readonly _tag: "Refused"; readonly reason: string }
  | { readonly _tag: "Cell"; readonly cell: Readonly<Record<string, unknown>> };

export const listCellParams = (
  column: ListColumn | undefined,
  itemId: string,
  cell: ListCell
): CellPlan => {
  if (column === undefined) {
    return { _tag: "Refused", reason: "This column no longer exists" };
  }
  const key = VALUE_KEYS[column.kind];
  if (!column.editable || key === null) {
    return { _tag: "Refused", reason: "This column can only change in Slack" };
  }
  const cellKind = CELL_KINDS[cell._tag];
  if (cellKind !== null && cellKind !== column.kind) {
    return {
      _tag: "Refused",
      reason: `${column.name} takes a ${column.kind} value`,
    };
  }
  return {
    _tag: "Cell",
    cell: {
      row_id: itemId,
      column_id: column.id,
      [key]: cellKind === null ? EMPTY_VALUES[column.kind] : cellValue(cell),
    },
  };
};
