import type { Conversation, Member } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline } from "@avazal/schema/chat-rich-text";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskRef,
} from "@avazal/schema/tasks";
import {
  conversationIdOf,
  FIXTURE_WORKSPACE_ID,
} from "@/components/dev/chat-fixture-board";

/* Rows from Paper "Todo sheet" (docs/design/todo-sheet/source/sheet.ts.txt), dated against a 3 November 2026 clock. */
export const TODO_SHEET_TODAY = new Date(2026, 10, 3, 12, 43);
export const TODO_SHEET_FILE = ExternalId.make("F0TODOSHEET");
export const TODO_SHEET_CONVERSATION = conversationIdOf("C0TEAM");

const person = (externalId: string, name: string): Member => ({
  workspaceId: FIXTURE_WORKSPACE_ID,
  externalId: ExternalId.make(externalId),
  orgExternalId: null,
  kind: "person",
  name,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const PEOPLE = {
  tanvir: person("U0TANVIR5", "Tanvir Ahmed"),
  charlie: person("U0CHARLIE", "Charlie Lamb"),
  owen: person("U0OWEN6", "Owen"),
  ayush: person("U0AYUSH", "Ayush"),
} as const;

type Who = keyof typeof PEOPLE | "gone";

const idOf = (who: Who) =>
  who === "gone" ? ExternalId.make("U0GONE") : PEOPLE[who].externalId;

export const TODO_SHEET_MEMBERS: readonly Member[] = Object.values(PEOPLE);

const channel = (
  externalId: string,
  name: string,
  kind: Conversation["kind"] = "channel"
): Conversation => ({
  id: conversationIdOf(externalId),
  workspaceId: FIXTURE_WORKSPACE_ID,
  externalId: ExternalId.make(externalId),
  kind,
  name,
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs:
    externalId === "C0TEAM"
      ? [{ kind: "list", label: "Todo", fileId: TODO_SHEET_FILE }]
      : [],
  huddle: null,
  latestMessageAt: null,
});

export const TODO_SHEET_CHANNELS: readonly Conversation[] = [
  channel("C0TEAM", "team"),
  channel("C0BILLING", "billing"),
  channel("C0BLUEBELL", "autumn-bluebell"),
  channel("C0SPECK", "autumn-speck"),
  channel("C0ERRORS", "errors"),
  channel("C0LEAD", "leadership", "private"),
  channel("C0INCIDENT", "inc-2026-03-15-emergency-review"),
];

const CHANNEL_IDS: Readonly<Record<string, string>> = {
  team: "C0TEAM",
  billing: "C0BILLING",
  "autumn-bluebell": "C0BLUEBELL",
  "autumn-speck": "C0SPECK",
  errors: "C0ERRORS",
  leadership: "C0LEAD",
  "inc-2026-03-15-emergency-review": "C0INCIDENT",
};

const field = (
  id: string,
  name: string,
  type: TaskField["type"],
  role: TaskField["role"] = null
): TaskField => ({ id, name, type, role, editable: true, system: false });

export const TODO_SHEET_FIELDS: readonly TaskField[] = [
  field("Title", "Todo", { _tag: "Text" }, "title"),
  field("Done", "Done", { _tag: "Checkbox" }, "done"),
  field("Assignee", "Assignee", { _tag: "Person", multi: true }, "assignee"),
  field("Due", "Due date", { _tag: "Date" }, "due"),
  field(
    "Priority",
    "Priority",
    {
      _tag: "Choice",
      variant: "priority",
      multi: false,
      options: [
        { id: "high", label: "High", color: null, group: null },
        { id: "medium", label: "Medium", color: null, group: null },
        { id: "low", label: "Low", color: null, group: null },
      ],
    },
    "priority"
  ),
  field("Message", "Message", { _tag: "Ref" }),
  field("Context", "Context", { _tag: "Text" }),
];

export interface SheetItem {
  readonly context?: string;
  readonly done?: boolean;
  readonly due?: string;
  readonly msg?: string | readonly string[];
  readonly pri?: "high" | "medium" | "low";
  readonly title: readonly Inline[] | string;
  readonly who?: readonly Who[];
}

const text = (inlines: readonly Inline[]): FieldValue => ({
  _tag: "Text",
  rich: { blocks: [{ _tag: "Section", inlines }] },
});

const refTo = (name: string, index: number): TaskRef => ({
  kind: "message",
  url: `https://autumn.slack.com/archives/${CHANNEL_IDS[name] ?? name}/p17300000000${String(index).padStart(5, "0")}`,
  label: null,
});

const valuesOf = (item: SheetItem, index: number): Task["values"] => {
  const title =
    typeof item.title === "string"
      ? [{ _tag: "Text" as const, text: item.title }]
      : item.title;
  return {
    ...(item.title === "" ? {} : { Title: text(title) }),
    Done: { _tag: "Checkbox", checked: item.done === true },
    ...(item.who === undefined
      ? {}
      : {
          Assignee: {
            _tag: "People",
            ids: item.who.map(idOf),
          },
        }),
    ...(item.due === undefined
      ? {}
      : { Due: { _tag: "Date", date: item.due } }),
    ...(item.pri === undefined
      ? {}
      : { Priority: { _tag: "Choices", ids: [item.pri] } }),
    ...(item.msg === undefined
      ? {}
      : {
          Message: {
            _tag: "Refs",
            refs: (typeof item.msg === "string" ? [item.msg] : item.msg).map(
              (name, at) => refTo(name, index * 10 + at)
            ),
          },
        }),
    ...(item.context === undefined
      ? {}
      : { Context: text([{ _tag: "Text", text: item.context }]) }),
  };
};

const HOUR_MS = 3_600_000;

const sheetTask = (
  id: string,
  item: SheetItem,
  index: number,
  updatedAt: Date
): Task => ({
  id: ExternalId.make(id),
  values: valuesOf(item, index),
  createdAt: null,
  createdBy: null,
  updatedAt,
  comments: null,
});

export const openTaskId = (index: number) =>
  `Rec0${String(index).padStart(2, "0")}`;
export const doneTaskId = (index: number) =>
  `Rec1${String(index).padStart(2, "0")}`;

export const tasksOf = (
  open: readonly SheetItem[],
  done: readonly SheetItem[]
): readonly Task[] => [
  ...open.map((item, index) =>
    sheetTask(
      openTaskId(index),
      item,
      index,
      new Date(TODO_SHEET_TODAY.getTime() - (index + 1) * HOUR_MS)
    )
  ),
  ...done.map((item, index) =>
    sheetTask(
      doneTaskId(index),
      { ...item, done: true },
      index + open.length,
      new Date(TODO_SHEET_TODAY.getTime() - (index + 1) * 24 * HOUR_MS)
    )
  ),
];
