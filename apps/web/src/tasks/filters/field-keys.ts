import { plainText } from "@avazal/schema/chat/messages/rich-text";
import {
  EMPTY_VALUE,
  type FieldKind,
  type FieldValue,
  type TaskField,
} from "@avazal/schema/tasks/tasks";
import { agentKeys } from "@/tasks/agents/agent-keys";

export interface FieldKey {
  readonly detail?: string;
  readonly id: string;
  readonly label: string;
  readonly rank: number | string;
}

export type NameOf = (memberId: string) => string;

type KeysOf = (
  value: FieldValue,
  field: TaskField,
  nameOf: NameOf
) => readonly FieldKey[];

const textKeys: KeysOf = (value) => {
  const text = value._tag === "Text" ? plainText(value.rich).trim() : "";
  return text === ""
    ? []
    : [{ id: text, label: text, rank: text.toLowerCase() }];
};

const numberKeys: KeysOf = (value) =>
  value._tag === "Number"
    ? [
        {
          id: String(value.value),
          label: String(value.value),
          rank: value.value,
        },
      ]
    : [];

const urlKeys = (urls: readonly string[]): readonly FieldKey[] =>
  urls.map((url) => ({ id: url, label: url, rank: url }));

const KEYS: Readonly<Record<FieldKind, KeysOf>> = {
  Text: textKeys,
  Unknown: textKeys,
  Choice: (value, field) => {
    if (value._tag !== "Choices" || field.type._tag !== "Choice") {
      return [];
    }
    const options = field.type.options;
    return value.ids.map((id) => {
      const index = options.findIndex((option) => option.id === id);
      return {
        id,
        label: options[index]?.label ?? id,
        rank: index === -1 ? options.length : index,
      };
    });
  },
  Person: (value, _field, nameOf) =>
    value._tag === "People"
      ? value.ids.map((id) => {
          const name = nameOf(id);
          return { id, label: name, rank: name.toLowerCase() };
        })
      : [],
  Date: (value) =>
    value._tag === "Date"
      ? [{ id: value.date, label: value.date, rank: value.date }]
      : [],
  Number: numberKeys,
  Rating: numberKeys,
  Vote: numberKeys,
  Checkbox: (value) => {
    const checked = value._tag === "Checkbox" && value.checked;
    return [
      {
        id: String(checked),
        label: checked ? "Done" : "Not done",
        rank: checked ? 1 : 0,
      },
    ];
  },
  Link: (value) => (value._tag === "Link" ? urlKeys([value.url]) : []),
  Contact: (value) => (value._tag === "Contact" ? urlKeys([value.value]) : []),
  Ref: (value) =>
    value._tag === "Refs" ? urlKeys(value.refs.map((ref) => ref.url)) : [],
  Agent: (value) => (value._tag === "Agent" ? agentKeys(value.claim) : []),
};

export const compareKeys = (
  left: FieldKey | undefined,
  right: FieldKey | undefined
): number => {
  if (left === undefined || right === undefined) {
    return Number(left === undefined) - Number(right === undefined);
  }
  if (typeof left.rank === "number" && typeof right.rank === "number") {
    return left.rank - right.rank;
  }
  return String(left.rank).localeCompare(String(right.rank));
};

export const keysOf = (
  value: FieldValue | undefined,
  field: TaskField,
  nameOf: NameOf
): readonly FieldKey[] =>
  KEYS[field.type._tag](value ?? EMPTY_VALUE, field, nameOf);
