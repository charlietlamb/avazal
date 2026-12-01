import {
  fitsPrompt,
  type ReportRoute,
  type TriggerCondition,
  type TriggerDraft,
  type TriggerField,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import { escaped } from "./text";

export type RuleShape = Pick<TriggerDraft, "prompt" | "routes" | "when">;

export interface RuleNames {
  readonly agent: string;
  readonly channels: ReadonlyMap<string, string>;
}

const WEEK: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const DAY_NAME: Readonly<Record<Weekday, string>> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

const PLACES: Readonly<Record<string, string>> = {
  "@dms": "your DMs",
  "@email": "email",
  "@slack-connect": "Slack Connect channels",
  "@replies": "thread replies",
};

const TYPE_WORD: Readonly<Record<string, string>> = {
  bug: "bug",
  question: "question",
  request: "request",
  feature_request: "feature request",
  other: "message",
};

const PRIORITY_WORD: Readonly<Record<string, string>> = {
  urgent: "urgent",
  attention: "important",
  normal: "normal",
  quiet: "quiet",
};

const CHANNEL_ID = /^[CGD][A-Z0-9]+$/;
const MEMBER_ID = /^member:([UW][A-Z0-9]+)$/;
const VOWEL = /^[aeiou]/i;

const listed = (words: readonly string[], joiner = "and") =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} ${joiner} ${words.at(-1)}`;

const sameDays = (days: readonly Weekday[], set: readonly Weekday[]) =>
  days.length === set.length && set.every((day) => days.includes(day));

const everyOf = (days: readonly Weekday[]) => {
  if (sameDays(days, WEEK)) {
    return "Every day";
  }
  if (sameDays(days, WEEK.slice(0, 5))) {
    return "Every weekday";
  }
  return `Every ${listed(WEEK.filter((day) => days.includes(day)).map((day) => DAY_NAME[day]))}`;
};

const clockOf = (at: string) => {
  const [hours = 0, minutes = 0] = at.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
};

const channelOf = (id: string, names: RuleNames) => {
  const external = names.channels.get(id);
  return external !== undefined && CHANNEL_ID.test(external)
    ? `<#${external}>`
    : "a channel";
};

const placeOf = (id: string, names: RuleNames) =>
  PLACES[id] ?? channelOf(id, names);

const senderOf = (id: string) => {
  if (id === "external") {
    return "a customer";
  }
  const member = MEMBER_ID.exec(id)?.[1];
  return member === undefined ? "someone" : `<@${member}>`;
};

const valuesOf = (
  conditions: readonly TriggerCondition[],
  field: TriggerField
) =>
  conditions.flatMap(({ fieldId, op }) => {
    if (fieldId !== field) {
      return [];
    }
    switch (op._tag) {
      case "Is":
        return op.values;
      case "Contains":
        return [op.text];
      default:
        return [];
    }
  });

const whenOfMessage = (
  conditions: readonly TriggerCondition[],
  names: RuleNames
) => {
  const of = (field: TriggerField) => valuesOf(conditions, field);
  const kinds = of("type").map((type) => TYPE_WORD[type] ?? escaped(type));
  const subject = [
    listed(
      of("priority").map((level) => PRIORITY_WORD[level] ?? escaped(level)),
      "or"
    ),
    kinds.length === 0 ? "message" : listed(kinds, "or"),
  ]
    .filter((word) => word !== "")
    .join(" ");
  const from = of("from").map(senderOf);
  const where = of("where").map((id) => placeOf(id, names));
  const about = of("about").map((text) => `“${escaped(text)}”`);
  return [
    `When ${VOWEL.test(subject) ? "an" : "a"} ${subject}`,
    from.length === 0 ? "" : ` from ${listed(from, "or")}`,
    where.length === 0 ? " comes in" : ` comes in ${listed(where, "or")}`,
    about.length === 0 ? "" : ` about ${listed(about, "or")}`,
    fitsPrompt(conditions) ? " that fits your words" : "",
  ].join("");
};

const routeOf = (route: ReportRoute, names: RuleNames) => {
  switch (route._tag) {
    case "Thread":
      return route.mode === "post"
        ? "replies in the thread"
        : "drafts a reply in the thread";
    case "Channel":
      return route.mode === "post"
        ? `posts in ${channelOf(route.conversationId, names)}`
        : `drafts a post for ${channelOf(route.conversationId, names)}`;
    case "List":
      return `adds a row to a list in ${channelOf(route.conversationId, names)}`;
    case "Me":
      return "DMs you the result";
    default:
      return route satisfies never;
  }
};

export const ruleSentence = (draft: RuleShape, names: RuleNames) => {
  const routes = (draft.routes ?? []).map((route) => routeOf(route, names));
  const actions = listed(routes.length === 0 ? ["DMs you"] : routes);
  const agent = escaped(names.agent);
  if (draft.when._tag === "Message") {
    return `${whenOfMessage(draft.when.conditions, names)}, ${agent} ${actions}.`;
  }
  const reads = draft.when.reads.map((id) => channelOf(id, names));
  const when = `${everyOf(draft.when.days)} at ${clockOf(draft.when.at)}`;
  return reads.length === 0
    ? `${when}, ${agent} ${actions}.`
    : `${when}, ${agent} reads ${listed(reads)} and ${actions}.`;
};
