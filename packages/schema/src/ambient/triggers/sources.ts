import { Schema } from "effect";
import { Weekday } from "../../calendar/scheduling";
import { ClockTime } from "../../chat/messages/saved";
import { MessageType, Priority } from "../classification";
import {
  MessageWhen,
  ReportRoute,
  ScheduleWhen,
  TriggerConditions,
  TriggerWhen,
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
      label: Schema.optional(Words),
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

const StoredRoutes = (defaultRoutes: readonly ReportRoute[]) =>
  Schema.optionalWith(Schema.Array(ReportRoute), {
    default: () => defaultRoutes,
  });

const StoredMessage = Schema.Struct({
  kind: Schema.optionalWith(Schema.Literal("message"), {
    default: () => "message",
  }),
  when: TriggerConditions,
  routes: StoredRoutes(WHEN_ROUTES.message.defaultRoutes),
});

const StoredSchedule = Schema.Struct({
  kind: Schema.Literal("schedule"),
  schedule: Schema.Struct({
    days: ScheduleWhen.fields.days,
    at: ScheduleWhen.fields.at,
    reads: ScheduleWhen.fields.reads,
  }),
  routes: StoredRoutes(WHEN_ROUTES.schedule.defaultRoutes),
});

const StoredRows = Schema.Union(StoredMessage, StoredSchedule);

export const StoredRule = Schema.transform(
  StoredRows,
  Schema.typeSchema(
    Schema.Struct({ when: TriggerWhen, routes: Schema.Array(ReportRoute) })
  ),
  {
    strict: true,
    decode: ({ routes, ...row }) =>
      row.kind === "message"
        ? { when: MessageWhen.make({ conditions: row.when }), routes }
        : { when: ScheduleWhen.make(row.schedule), routes },
    encode: ({ when, routes }): typeof StoredRows.Type =>
      when._tag === "Message"
        ? { kind: "message", when: when.conditions, routes }
        : {
            kind: "schedule",
            schedule: { days: when.days, at: when.at, reads: when.reads },
            routes,
          },
  }
);
export type StoredRule = typeof StoredRule.Type;
