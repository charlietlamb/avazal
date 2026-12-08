import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import type {
  FieldValue,
  Task,
  TaskField,
  TaskRef,
} from "@avazal/schema/tasks/tasks";
import { ChoiceOptionId, TaskFieldId } from "@avazal/schema/tasks/tasks";
import {
  conversationIdOf,
  FIXTURE_WORKSPACE_ID,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

export const TODO_SHEET_TODAY = new Date(2026, 10, 4, 12, 0);
export const TODO_SHEET_FILE = ExternalId.make("F0TODOSHEET");
export const TODO_SHEET_CONVERSATION = conversationIdOf("C0TEAM");
export const TODO_SHEET_ME = ExternalId.make("U0CHARLIE");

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
  charlie: person("U0CHARLIE", "Charlie Lamb"),
  tanvir: person("U0TANVIR5", "Tanvir"),
  owen: person("U0OWEN6", "Owen"),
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
  channel("C0READYMAG", "autumn-readymag", "private"),
  channel("C0INCIDENTS", "incidents"),
  channel("C0BILLING", "billing"),
  channel("C0ESCALATE", "suzy-escalations-enterprise"),
];

const field = (
  id: string,
  name: string,
  type: TaskField["type"],
  role: TaskField["role"] = null
): TaskField => ({
  id: TaskFieldId.make(id),
  name,
  type,
  role,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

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
        {
          id: ChoiceOptionId.make("high"),
          label: "High",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make("medium"),
          label: "Medium",
          color: null,
          group: null,
        },
        {
          id: ChoiceOptionId.make("low"),
          label: "Low",
          color: null,
          group: null,
        },
      ],
    },
    "priority"
  ),
  field("Message", "Message", { _tag: "Ref", accepts: "message" }),
  field("Context", "Context", { _tag: "Text" }),
];

export interface SheetItem {
  readonly comments?: number;
  readonly context?: string;
  readonly done?: boolean;
  readonly due?: string;
  readonly id: number;
  readonly msg?: readonly (string | null)[];
  readonly pri?: "high" | "medium" | "low";
  readonly title: readonly Inline[] | string;
  readonly who?: readonly Who[];
}

const text = (inlines: readonly Inline[]): FieldValue => ({
  _tag: "Text",
  rich: { blocks: [{ _tag: "Section", inlines }] },
});

const refTo = (channelId: string | null, at: number): TaskRef => ({
  kind: "message",
  url: `https://autumn.slack.com/archives/${channelId ?? "C0GONE"}/p1793700000${String(at).padStart(6, "0")}`,
  label: null,
});

const valuesOf = (item: SheetItem): Task["values"] => {
  const title =
    typeof item.title === "string"
      ? [{ _tag: "Text" as const, text: item.title }]
      : item.title;
  return {
    ...(item.title === "" ? {} : { Title: text(title) }),
    Done: { _tag: "Checkbox", checked: item.done === true },
    ...(item.who === undefined
      ? {}
      : { Assignee: { _tag: "People", ids: item.who.map(idOf) } }),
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
            refs: item.msg.map((id, at) => refTo(id, item.id * 10 + at)),
          },
        }),
    ...(item.context === undefined
      ? {}
      : { Context: text([{ _tag: "Text", text: item.context }]) }),
  };
};

const HOUR_MS = 3_600_000;

export const sheetTaskId = (id: number) =>
  ExternalId.make(`Rec${String(id).padStart(3, "0")}`);

export const tasksOf = (items: readonly SheetItem[]): readonly Task[] =>
  items
    .map(
      (item, index): Task => ({
        id: sheetTaskId(item.id),
        values: valuesOf(item),
        createdAt: null,
        createdBy: null,
        updatedAt: new Date(TODO_SHEET_TODAY.getTime() - item.id * HOUR_MS),
        comments: item.comments ?? 0,
        position: 1_793_567_470 + index,
        viewPositions: {},
      })
    )
    .toReversed();
