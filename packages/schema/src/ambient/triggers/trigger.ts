import { Filter, isBlankText } from "@avazal/search/filters/filter";
import {
  filtersBranchlessEvents,
  GithubWhen,
} from "@avazal/triggers/schema/github-when";
import { ANY, Selection, selectsOnly } from "@avazal/triggers/schema/selection";
import { Option, Schema } from "effect";
import { ModelPick } from "../../agents/runs/run";
import { Weekday } from "../../calendar/scheduling";
import { ConversationId, SlackFileId } from "../../chat/ids";
import { ClockTime } from "../../chat/messages/saved";
import { TriggerSensitivity } from "../policy";
import { itemListKey, itemListOf } from "./item-list";
import { PromptRefs, REFS_MISPLACED, refsPointAt } from "./prompt";
import { TriggerId } from "./trigger-id";
import {
  MAX_REF_ID,
  MAX_SCHEDULE_READS,
  MAX_TRIGGER_ROUTES,
  withinBounds,
} from "./trigger-limits";

export const TriggerScope = Schema.Literal("team", "personal");
export type TriggerScope = typeof TriggerScope.Type;

export const TriggerField = Schema.Literal(
  "type",
  "priority",
  "about",
  "where",
  "from",
  "item"
);
export type TriggerField = typeof TriggerField.Type;

export const TriggerCondition = Schema.Struct({
  ...Filter.fields,
  fieldId: TriggerField.annotations({
    description: "What the condition tests about a message.",
  }),
});
export type TriggerCondition = typeof TriggerCondition.Type;

export const MAX_TRIGGER_CONDITIONS = 6;

export const TriggerConditions = Schema.Array(TriggerCondition).pipe(
  Schema.maxItems(MAX_TRIGGER_CONDITIONS)
);
export type TriggerConditions = typeof TriggerConditions.Type;

export const PRIVATE_PLACES: readonly string[] = ["@dms", "@email"];

export const EXTERNAL_SENDER = "external";

export const APP_SENDER = "app";

export const REPLY_PLACE = "@replies";

export const isPrivatePlace = (id: string) => PRIVATE_PLACES.includes(id);

const readsPrivatePlace = ({ fieldId, op }: TriggerCondition) =>
  fieldId === "where" && op._tag === "Is" && op.values.some(isPrivatePlace);

export const SlackEvent = Schema.Literal(
  "message",
  "reply",
  "mention",
  "direct",
  "reaction",
  "file"
);
export type SlackEvent = typeof SlackEvent.Type;

export const MessageWhen = Schema.TaggedStruct("Message", {
  events: Schema.optionalWith(Selection(SlackEvent), { default: () => ANY }),
  conditions: TriggerConditions,
});
export type MessageWhen = typeof MessageWhen.Type;

export const ScheduleWhen = Schema.TaggedStruct("Schedule", {
  days: Schema.NonEmptyArray(Weekday).pipe(Schema.maxItems(7)),
  at: ClockTime,
  reads: Schema.optionalWith(Schema.Array(ConversationId), {
    default: () => [],
  }),
});
export type ScheduleWhen = typeof ScheduleWhen.Type;

export const TriggerSource = Schema.Union(
  MessageWhen,
  ScheduleWhen,
  GithubWhen
).annotations({
  identifier: "TriggerSource",
  description: "What starts a trigger: messages, a schedule or GitHub.",
});
export type TriggerSource = typeof TriggerSource.Type;
export type SourceTag = TriggerSource["_tag"];
export type SourceOf<T extends SourceTag> = Extract<
  TriggerSource,
  { readonly _tag: T }
>;

export const SourceKind = Schema.Literal("message", "schedule", "github");
export type SourceKind = typeof SourceKind.Type;

const KIND_OF: Readonly<Record<SourceTag, SourceKind>> = {
  Message: "message",
  Schedule: "schedule",
  Github: "github",
};

export const kindOf = (source: TriggerSource): SourceKind =>
  KIND_OF[source._tag];

export const SourcesWhen = Schema.Struct({
  sources: Schema.NonEmptyArray(TriggerSource).pipe(
    Schema.maxItems(SourceKind.literals.length),
    Schema.filter(
      (sources) =>
        new Set(sources.map(({ _tag }) => _tag)).size === sources.length ||
        "Each source appears once."
    )
  ),
  fitsPrompt: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});

const SingleSourceWhen = Schema.transform(
  TriggerSource,
  Schema.typeSchema(SourcesWhen),
  {
    strict: true,
    decode: (source): typeof SourcesWhen.Type => ({
      sources: [source],
      fitsPrompt: false,
    }),
    encode: ({ sources }) => sources[0],
  }
);

export const TriggerWhen = Schema.Union(
  SourcesWhen,
  SingleSourceWhen
).annotations({
  identifier: "TriggerWhen",
  description:
    "What starts a trigger, and whether a match must also fit its prompt. A single source on its own is read as the only source.",
});
export type TriggerWhen = typeof TriggerWhen.Type;

export interface WhenSources {
  readonly sources: readonly TriggerSource[];
}

export const kindsOf = (when: WhenSources): readonly SourceKind[] =>
  when.sources.map(kindOf);

export const sourceOf = <T extends SourceTag>(
  when: WhenSources,
  tag: T
): Option.Option<SourceOf<T>> =>
  Option.fromNullable(
    when.sources.find((source): source is SourceOf<T> => source._tag === tag)
  );

export const hasSource = (when: WhenSources, tag: SourceTag) =>
  when.sources.some((source) => source._tag === tag);

export const whenOf = (
  source: TriggerSource,
  fitsPrompt = false
): TriggerWhen => ({ sources: [source], fitsPrompt });

export const conditionsOf = (when: WhenSources): readonly TriggerCondition[] =>
  Option.match(sourceOf(when, "Message"), {
    onNone: () => [],
    onSome: ({ conditions }) => conditions,
  });

export const scheduleOf = (when: TriggerWhen) => sourceOf(when, "Schedule");

export const readsOf = (when: TriggerWhen): readonly ConversationId[] =>
  Option.match(scheduleOf(when), {
    onNone: () => [],
    onSome: ({ reads }) => reads,
  });

const watchedIn = (conditions: readonly Filter[]) =>
  conditions.flatMap(({ fieldId, op }) =>
    fieldId === "item" && op._tag === "Is" ? op.values : []
  );

export const itemListsOf = (when: TriggerWhen): readonly string[] =>
  watchedIn(conditionsOf(when));

export const TriggerAgent = Schema.Union(
  Schema.TaggedStruct("Avazal", {}),
  Schema.TaggedStruct("Connected", ModelPick.fields)
);
export type TriggerAgent = typeof TriggerAgent.Type;

export const canRunTriggers = (agent: TriggerAgent) =>
  agent._tag === "Connected";

export const pickOf = (agent: TriggerAgent | null): ModelPick | null => {
  if (agent?._tag !== "Connected") {
    return null;
  }
  const { _tag, ...pick } = agent;
  return pick;
};

const mode = Schema.optionalWith(Schema.Literal("draft", "post"), {
  default: () => "draft",
});

export const ListAction = Schema.Literal("add", "update");
export type ListAction = typeof ListAction.Type;

export const ReportRoute = Schema.Union(
  Schema.TaggedStruct("Thread", { mode }),
  Schema.TaggedStruct("Channel", { conversationId: ConversationId, mode }),
  Schema.TaggedStruct("List", {
    conversationId: ConversationId,
    listId: SlackFileId,
    action: Schema.optional(ListAction),
    comment: Schema.optional(Schema.Boolean),
  }),
  Schema.TaggedStruct("Me", {})
);
export type ReportRoute = typeof ReportRoute.Type;

export type ListRoute = Extract<ReportRoute, { readonly _tag: "List" }>;

export type PlacedRoute = Extract<
  ReportRoute,
  { readonly conversationId: unknown }
>;

export type ModeRoute = Extract<ReportRoute, { readonly mode: unknown }>;

export const isPlaced = (route: ReportRoute): route is PlacedRoute =>
  route._tag === "Channel" || route._tag === "List";

export const placesOf = (routes: readonly ReportRoute[]) =>
  routes.filter(isPlaced).map(({ conversationId }) => conversationId);

export const hasMode = (route: ReportRoute): route is ModeRoute =>
  route._tag === "Thread" || route._tag === "Channel";

export const posts = (
  route: ReportRoute
): route is ModeRoute & { readonly mode: "post" } =>
  hasMode(route) && route.mode === "post";

export const messagesOwner = (routes: readonly ReportRoute[]) =>
  routes.some(({ _tag }) => _tag === "Me");

export type ItemRoute = ListRoute & { readonly action: "update" };

export const updatesItem = (route: ReportRoute): route is ItemRoute =>
  route._tag === "List" && route.action === "update";

const watchesLists = ({ fieldId, op }: TriggerCondition) =>
  fieldId !== "item" ||
  (op._tag === "Is" &&
    op.values.length > 0 &&
    op.values.every((key) => Option.isSome(itemListOf(key))));

const unwatchedLists = (
  conditions: readonly Filter[],
  routes: readonly ReportRoute[]
) => {
  const watched = watchedIn(conditions);
  return [...new Set(routes.filter(updatesItem).map(itemListKey))].filter(
    (key) => !watched.includes(key)
  );
};

export const watchingUpdates = <C extends Filter>(
  conditions: readonly C[],
  routes: readonly ReportRoute[]
): readonly (C | TriggerCondition)[] => {
  const missing = unwatchedLists(conditions, routes);
  return missing.length === 0
    ? conditions
    : [...conditions, { fieldId: "item", op: { _tag: "Is", values: missing } }];
};

const updatesWatchedList = (
  when: TriggerWhen,
  routes: readonly ReportRoute[]
) => unwatchedLists(conditionsOf(when), routes).length === 0;

interface WhenRoutes {
  readonly allowedRoutes: readonly ReportRoute["_tag"][];
  readonly defaultRoutes: readonly ReportRoute[];
}

const UNTHREADED: WhenRoutes = {
  allowedRoutes: ["Channel", "List", "Me"],
  defaultRoutes: [],
};

export const WHEN_ROUTES: Readonly<Record<SourceKind, WhenRoutes>> = {
  message: {
    allowedRoutes: ["Thread", "Channel", "List", "Me"],
    defaultRoutes: [{ _tag: "Thread", mode: "draft" }],
  },
  schedule: UNTHREADED,
  github: UNTHREADED,
};

export const defaultRoutesOf = (when: WhenSources): readonly ReportRoute[] =>
  kindsOf(when).flatMap((kind) => WHEN_ROUTES[kind].defaultRoutes);

const watchesPrivate = (when: TriggerWhen) =>
  Option.exists(
    sourceOf(when, "Message"),
    ({ conditions, events }) =>
      selectsOnly(events, "direct") || conditions.some(readsPrivatePlace)
  );

export const routeAllowed = (when: WhenSources, route: ReportRoute) =>
  kindsOf(when).some((kind) =>
    WHEN_ROUTES[kind].allowedRoutes.includes(route._tag)
  );

export const PauseReason = Schema.Literal(
  "daily_limit",
  "key_broken",
  "no_credits"
);
export type PauseReason = typeof PauseReason.Type;

export const TriggerPause = Schema.Struct({
  reason: PauseReason,
  until: Schema.NullOr(Schema.Date),
  since: Schema.Date,
});
export type TriggerPause = typeof TriggerPause.Type;

export const TRIGGER_NAME_MAX = 60;

export const TRIGGER_PROMPT_MAX = 2000;

export const nameFrom = (text: string) => {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > TRIGGER_NAME_MAX
    ? `${line.slice(0, TRIGGER_NAME_MAX - 1).trimEnd()}…`
    : line;
};

const TriggerFields = Schema.Struct({
  name: Schema.Trim.pipe(
    Schema.minLength(1),
    Schema.maxLength(TRIGGER_NAME_MAX)
  ),
  scope: TriggerScope,
  when: TriggerWhen,
  agent: TriggerAgent,
  prompt: Schema.Trim.pipe(
    Schema.minLength(1),
    Schema.maxLength(TRIGGER_PROMPT_MAX)
  ),
  refs: Schema.optional(PromptRefs),
  routes: Schema.optional(
    Schema.Array(ReportRoute).pipe(Schema.maxItems(MAX_TRIGGER_ROUTES))
  ),
  sensitivity: Schema.optional(TriggerSensitivity),
});

export const TriggerDraft = TriggerFields.pipe(
  Schema.filter(
    ({ when }) =>
      !conditionsOf(when).some(({ op }) => isBlankText(op)) ||
      "A condition that looks for text needs some text."
  ),
  Schema.filter(
    ({ scope, when }) =>
      scope === "personal" ||
      !watchesPrivate(when) ||
      "A team trigger can't watch DMs or email."
  ),
  Schema.filter(
    ({ when, routes = [] }) =>
      routes.every((route) => routeAllowed(when, route)) ||
      "Only a message trigger has a thread to reply in."
  ),
  Schema.filter(
    ({ when }) =>
      conditionsOf(when).every(watchesLists) ||
      "An open item condition needs a list to watch."
  ),
  Schema.filter(
    ({ when, routes = [] }) =>
      updatesWatchedList(when, routes) ||
      "Updating an item needs a condition that watches the same list."
  ),
  Schema.filter(
    ({ prompt, refs = [] }) => refsPointAt(prompt, refs) || REFS_MISPLACED
  ),
  Schema.filter(
    ({ when, refs = [] }) =>
      (conditionsOf(when).every(withinBounds) &&
        readsOf(when).length <= MAX_SCHEDULE_READS &&
        refs.every(({ id }) => id.length <= MAX_REF_ID)) ||
      "A condition, schedule or mention has too many values or too much text."
  ),
  Schema.filter(
    ({ when }) =>
      !Option.exists(sourceOf(when, "Github"), filtersBranchlessEvents) ||
      "Issues and pull request comments have no branch, so a branch filter never matches them."
  )
).annotations({
  identifier: "TriggerDraft",
  description: "A trigger's name, scope, when, agent, prompt and routes.",
});
export type TriggerDraft = typeof TriggerDraft.Type;

export const Trigger = Schema.Struct({
  ...TriggerFields.fields,
  routes: Schema.Array(ReportRoute),
  sensitivity: TriggerSensitivity,
  id: TriggerId,
  ownerId: Schema.String.annotations({
    description: "The Avazal user who created the trigger.",
  }),
  agent: Schema.NullOr(TriggerAgent),
  enabled: Schema.Boolean,
  paused: Schema.NullOr(TriggerPause),
  lastRunAt: Schema.NullOr(Schema.Date),
  suggested: Schema.Boolean,
}).annotations({
  identifier: "Trigger",
  description: "A saved trigger with its owner, state and last run.",
});
export type Trigger = typeof Trigger.Type;

export const TriggerSwitch = Schema.Struct({ enabled: Schema.Boolean });
export type TriggerSwitch = typeof TriggerSwitch.Type;
