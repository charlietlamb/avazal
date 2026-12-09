import { SLACK_EVENT_WORDS } from "@avazal/schema/ambient/triggers/slack-event-words";
import type {
  MessageWhen,
  ScheduleWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  githubClause,
  listed,
  pickedPhrases,
} from "@avazal/triggers/schema/event-words";
import type { GithubRepositoryId } from "@avazal/triggers/schema/github-when";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { wallClock } from "@avazal/ui/lib/time/time-label";
import { daysLabel } from "@/triggers/schedule-days";
import type {
  ReportRoute,
  TriggerSource,
  WhenSources,
} from "@/triggers/trigger-model";
import { type RouteNames, routeLabel } from "@/triggers/trigger-routes";
import {
  type Clause,
  clauseLabel,
  clausesOf,
} from "@/triggers/trigger-sentence";

export interface RulePart {
  readonly strong: boolean;
  readonly text: string;
}

const plain = (text: string): RulePart => ({ strong: false, text });
const strong = (text: string): RulePart => ({ strong: true, text });

const CONNECTOR: Readonly<Record<string, string>> = {
  about: " about ",
  from: " from ",
  where: " in ",
  item: " about an open item in ",
};

const VOWEL_START = /^[aeiou]/;

const kindParts = (fieldId: string | undefined, label: string) => {
  const noun = label.toLowerCase();
  return fieldId === "priority"
    ? [plain("When a message is "), strong(noun)]
    : [
        plain(VOWEL_START.test(noun) ? "When an " : "When a "),
        strong(noun),
        plain(" is posted"),
      ];
};

const scheduleParts = (
  { at, days, reads }: ScheduleWhen,
  fields: ReadonlyMap<string, FilterField>
): readonly RulePart[] => {
  const place = fields.get("where");
  const read = reads.map((id) => `#${place?.valueLabel(id) ?? "channel"}`);
  return [
    strong(daysLabel(days)),
    plain(" at "),
    strong(wallClock(at)),
    ...(read.length === 0 ? [] : [plain(", reads "), strong(read.join(", "))]),
  ];
};

const messageLead = (
  { events }: MessageWhen,
  kind: Clause | undefined,
  fields: ReadonlyMap<string, FilterField>
): readonly RulePart[] => {
  if (events._tag === "Only") {
    return [
      plain("When "),
      strong(listed(pickedPhrases(events, SLACK_EVENT_WORDS), "or")),
    ];
  }
  return kind === undefined
    ? [plain("When a message arrives")]
    : kindParts(kind.filters[0]?.fieldId, clauseLabel(kind, fields));
};

const messageParts = (
  message: MessageWhen,
  fields: ReadonlyMap<string, FilterField>
): readonly RulePart[] => {
  const clauses = clausesOf(message.conditions);
  const kind = clauses.find(({ key }) => CONNECTOR[key] === undefined);
  return [
    ...messageLead(message, kind, fields),
    ...clauses.flatMap((clause) => {
      const connector = CONNECTOR[clause.key];
      return connector === undefined
        ? []
        : [plain(connector), strong(clauseLabel(clause, fields))];
    }),
  ];
};

const sourceParts = (
  source: TriggerSource,
  fields: ReadonlyMap<string, FilterField>,
  repository: (id: GithubRepositoryId) => string
): readonly RulePart[] => {
  switch (source._tag) {
    case "GmailReceived":
      return [plain("When "), strong("new inbox mail arrives")];
    case "Message":
      return messageParts(source, fields);
    case "Github":
      return [plain("When "), strong(githubClause(source, repository))];
    case "Schedule":
      return scheduleParts(source, fields);
    default:
      return source satisfies never;
  }
};

const whenParts = (
  { sources }: WhenSources,
  fields: ReadonlyMap<string, FilterField>,
  repository: (id: GithubRepositoryId) => string
) =>
  sources.flatMap((source, index) => [
    ...(index === 0 ? [] : [plain(", or ")]),
    ...sourceParts(source, fields, repository),
  ]);

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

export const ruleParts = ({
  agent,
  fields,
  names,
  repository,
  routes,
  when,
}: {
  readonly agent: string;
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly names: RouteNames;
  readonly repository: (id: GithubRepositoryId) => string;
  readonly routes: readonly ReportRoute[];
  readonly when: WhenSources;
}): readonly RulePart[] => {
  if (routes.some(({ _tag }) => _tag === "InAvazal")) {
    return [
      ...whenParts(when, fields, repository),
      plain(", Avazal records it here."),
    ];
  }
  const outcome =
    routes.length === 0
      ? "runs"
      : routes
          .map((route) => lowerFirst(routeLabel(route, names)))
          .join(" and ");
  return [
    ...whenParts(when, fields, repository),
    plain(`, ${agent} ${outcome}`),
  ];
};
