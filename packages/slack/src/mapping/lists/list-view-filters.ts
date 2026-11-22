import type { Filter } from "@avazal/schema/filters/filter";
import { VIEWER } from "@avazal/schema/tasks/tasks";
import { IsoDay } from "@avazal/schema/time/iso-day";
import { Schema } from "effect";
import type { SlackViewFilter } from "../../schemas/lists/list-views";

const SLACK_VIEWER = "viewer";
const TEXT_TYPES: ReadonlySet<string> = new Set([
  "text",
  "rich_text",
  "email",
  "phone",
]);

export interface SlackFilterJson {
  readonly column_id: string;
  readonly operator: string;
  readonly values: readonly string[];
}

export const textColumnsOf = (
  columns: readonly { readonly id: string; readonly type: string }[]
): ReadonlySet<string> =>
  new Set(
    columns
      .filter((column) => TEXT_TYPES.has(column.type))
      .map((column) => column.id)
  );

const isDay = Schema.is(IsoDay);

const fromSlackValue = (value: string) =>
  value === SLACK_VIEWER ? VIEWER : value;

const toSlackValue = (value: string) =>
  value === VIEWER ? SLACK_VIEWER : value;

/* The operators Slack's views accept, checked against lists.views.update on avazal.slack.com. */
export const fromSlackFilter = (
  filter: SlackViewFilter,
  textColumns: ReadonlySet<string>
): Filter | null => {
  const values = (filter.values ?? [])
    .filter((value): value is string => typeof value === "string")
    .map(fromSlackValue);
  const [first] = values;
  const fieldId = filter.column_id;
  switch (filter.operator) {
    case "contains":
      if (first === undefined) {
        return null;
      }
      return textColumns.has(fieldId)
        ? { fieldId, op: { _tag: "Contains", text: first } }
        : { fieldId, op: { _tag: "Is", values } };
    case "does_not_contain":
      return values.length === 0
        ? null
        : { fieldId, op: { _tag: "IsNot", values } };
    case "is_empty":
      return { fieldId, op: { _tag: "Empty" } };
    case "is_not_empty":
      return { fieldId, op: { _tag: "NotEmpty" } };
    case "less_than":
      return first !== undefined && isDay(first)
        ? { fieldId, op: { _tag: "Before", date: first } }
        : null;
    case "greater_than":
      return first !== undefined && isDay(first)
        ? { fieldId, op: { _tag: "After", date: first } }
        : null;
    default:
      return null;
  }
};

const slackFilter = (
  column_id: string,
  operator: string,
  values: readonly string[]
): SlackFilterJson => ({
  column_id,
  operator,
  values: values.map(toSlackValue),
});

export const toSlackFilter = ({ fieldId, op }: Filter): SlackFilterJson => {
  switch (op._tag) {
    case "Is":
      return slackFilter(fieldId, "contains", op.values);
    case "IsNot":
      return slackFilter(fieldId, "does_not_contain", op.values);
    case "Contains":
      return slackFilter(fieldId, "contains", [op.text]);
    case "Empty":
      return slackFilter(fieldId, "is_empty", []);
    case "NotEmpty":
      return slackFilter(fieldId, "is_not_empty", []);
    case "Before":
      return slackFilter(fieldId, "less_than", [op.date]);
    default:
      return slackFilter(fieldId, "greater_than", [op.date]);
  }
};
