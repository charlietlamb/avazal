import { GithubFields } from "@avazal/triggers/schema/github-when";
import { Selection } from "@avazal/triggers/schema/selection";
import { ParseResult, Schema, Struct } from "effect";
import { Weekday } from "../../calendar/scheduling";
import { ClockTime } from "../../chat/messages/saved";
import { MessageType, Priority } from "../classification";
import {
  MAX_TRIGGER_CONDITIONS,
  MessageWhen,
  ReportRoute,
  ScheduleWhen,
  SlackEvent,
  SourceKind,
  SourcesWhen,
  type SourceTag,
  TriggerCondition,
  TriggerField,
  WHEN_ROUTES,
} from "./trigger";

const Words = Schema.Array(Schema.NonEmptyTrimmedString).pipe(
  Schema.maxItems(10)
);

export const WHEN_SOURCES = {
  message: {
    schema: MessageWhen,
    ...WHEN_ROUTES.message,
    describeFields: {
      type: Schema.optional(Schema.Array(MessageType)),
      priority: Schema.optional(Schema.Array(Priority)),
      from: Schema.optional(Words),
      where: Schema.optional(Words),
      about: Schema.optional(Words),
      item: Schema.optional(Schema.NonEmptyTrimmedString),
    },
  },
  schedule: {
    schema: ScheduleWhen,
    ...WHEN_ROUTES.schedule,
    describeFields: {
      days: Schema.optional(Schema.Array(Weekday)),
      at: Schema.optional(ClockTime),
      reads: Schema.optional(Words),
    },
  },
};

const StoredCondition = Schema.Struct({
  ...TriggerCondition.fields,
  fieldId: Schema.Union(TriggerField, Schema.Literal("label", "prompt")),
});
type StoredCondition = typeof StoredCondition.Type;

const ScheduleFields = Schema.Struct(Struct.omit(ScheduleWhen.fields, "_tag"));

const StoredRow = Schema.Struct({
  sources: Schema.NonEmptyArray(SourceKind),
  when: Schema.NullOr(
    Schema.Array(StoredCondition).pipe(Schema.maxItems(MAX_TRIGGER_CONDITIONS))
  ),
  events: Schema.NullOr(Schema.encodedSchema(Selection(SlackEvent))),
  schedule: Schema.NullOr(Schema.encodedSchema(ScheduleFields)),
  github: Schema.NullOr(Schema.encodedSchema(GithubFields)),
  fitsPrompt: Schema.Boolean,
  routes: Schema.Array(ReportRoute),
});
type StoredRow = typeof StoredRow.Type;

const RuleShape = Schema.Struct({
  when: SourcesWhen,
  routes: Schema.Array(ReportRoute),
});
type RuleEncoded = typeof RuleShape.Encoded;
type SourceEncoded = RuleEncoded["when"]["sources"][number];

const currentOf = ({ fieldId, ...rest }: StoredCondition) =>
  fieldId === "prompt"
    ? []
    : [
        {
          ...rest,
          fieldId: fieldId === "label" ? ("about" as const) : fieldId,
        },
      ];

const ORDER: readonly SourceTag[] = ["Message", "Github", "Schedule"];

const sourcesOf = (row: StoredRow): readonly SourceEncoded[] =>
  [
    ...(row.sources.includes("message")
      ? [
          {
            _tag: "Message" as const,
            conditions: (row.when ?? []).flatMap(currentOf),
            ...(row.events === null ? {} : { events: row.events }),
          },
        ]
      : []),
    ...(row.sources.includes("schedule") && row.schedule !== null
      ? [{ _tag: "Schedule" as const, ...row.schedule }]
      : []),
    ...(row.sources.includes("github") && row.github !== null
      ? [{ _tag: "Github" as const, ...row.github }]
      : []),
  ].toSorted((a, b) => ORDER.indexOf(a._tag) - ORDER.indexOf(b._tag));

const KIND: Readonly<Record<SourceTag, SourceKind>> = {
  Message: "message",
  Schedule: "schedule",
  Github: "github",
};

const find = <T extends SourceTag>(
  sources: readonly SourceEncoded[],
  tag: T
): Extract<SourceEncoded, { readonly _tag: T }> | undefined =>
  sources.find(
    (source): source is Extract<SourceEncoded, { readonly _tag: T }> =>
      source._tag === tag
  );

const rowOf = ({ when, routes }: RuleEncoded): StoredRow => {
  const message = find(when.sources, "Message");
  const schedule = find(when.sources, "Schedule");
  const github = find(when.sources, "Github");
  const [first, ...rest] = when.sources.map(({ _tag }) => KIND[_tag]);
  return {
    sources: [first ?? "message", ...rest],
    when: message === undefined ? null : message.conditions,
    events: message?.events ?? null,
    schedule: schedule === undefined ? null : Struct.omit(schedule, "_tag"),
    github: github === undefined ? null : Struct.omit(github, "_tag"),
    fitsPrompt: when.fitsPrompt ?? false,
    routes: routes as StoredRow["routes"],
  };
};

export const StoredRule = Schema.transformOrFail(StoredRow, RuleShape, {
  strict: true,
  decode: (row, _, ast) => {
    const [first, ...rest] = sourcesOf(row);
    return first === undefined
      ? ParseResult.fail(new ParseResult.Type(ast, row, "No readable source."))
      : ParseResult.succeed({
          when: {
            sources: [first, ...rest],
            fitsPrompt:
              row.fitsPrompt ||
              (row.when ?? []).some(({ fieldId }) => fieldId === "prompt"),
          },
          routes: row.routes,
        });
  },
  encode: (rule) => ParseResult.succeed(rowOf(rule)),
});
export type StoredRule = typeof StoredRule.Type;
