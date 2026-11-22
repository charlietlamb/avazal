import type {
  MessageType,
  Priority,
} from "@avazal/schema/ambient/classification";
import {
  PRIVATE_PLACES,
  type TriggerField,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import {
  type FilterDates,
  type FilterField,
  type FilterValue,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  ChatTextIcon,
  HashIcon,
  type Icon,
  TagIcon,
  UserIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { createElement } from "react";

const PRIORITY_LABEL: Readonly<Record<Priority, string>> = {
  urgent: "Urgent",
  attention: "High",
  normal: "Normal",
  quiet: "Quiet",
};

const TYPE_LABEL: Readonly<Record<MessageType, string>> = {
  bug: "Bug",
  question: "Question",
  request: "Request",
  feature_request: "Feature request",
  other: "Other",
};

const PLACE_LABEL: Readonly<Record<string, string>> = {
  "@dms": "DMs",
  "@email": "Email",
  "@slack-connect": "Slack Connect",
};

const MEMBER_PREFIX = "member:";

export const NO_DATES: FilterDates = {
  label: (iso) => iso,
  shift: (iso) => iso,
  today: "",
};

export interface TriggerSources {
  readonly channels: readonly Conversation[];
  readonly people: readonly Member[];
  readonly scope: TriggerScope;
}

const entries = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels).map(([id, label]) => ({ id, label }));

const field = (
  id: TriggerField,
  label: string,
  icon: Icon,
  options: () => readonly FilterValue[]
): FilterField => ({
  icon: createElement(icon),
  id,
  label,
  ops: ["Is"],
  valueLabel: (value) =>
    options().find((option) => option.id === value)?.label ?? value,
  values: (query) =>
    options().filter(({ label: text }) => matchesQuery(query)(text)),
});

const placeOptions = ({ channels, scope }: TriggerSources) => [
  ...channels.map(({ id, name }) => ({ id, label: name ?? "channel" })),
  ...entries(PLACE_LABEL).filter(
    ({ id }) => scope === "personal" || !PRIVATE_PLACES.includes(id)
  ),
];

const personOptions = ({ people }: TriggerSources) =>
  people
    .filter((person) => person.kind === "person" && !person.deleted)
    .map((person) => ({
      id: `${MEMBER_PREFIX}${person.externalId}`,
      label: person.displayName || person.name,
    }));

export const triggerFields = (sources: TriggerSources): FilterField[] => [
  field("type", "Type", TagIcon, () => entries(TYPE_LABEL)),
  field("priority", "Priority", WarningCircleIcon, () =>
    entries(PRIORITY_LABEL)
  ),
  field("where", "In", HashIcon, () => placeOptions(sources)),
  field("from", "From", UserIcon, () => personOptions(sources)),
  {
    icon: createElement(ChatTextIcon),
    id: "about",
    label: "About",
    ops: ["Contains"],
    valueLabel: (value) => value,
    values: () => [],
  },
];
