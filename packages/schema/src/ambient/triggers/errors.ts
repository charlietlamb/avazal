import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AgentRunId } from "../../agents/runs/ids";

export class TriggerNotFound extends Schema.TaggedError<TriggerNotFound>()(
  "TriggerNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class TriggerLimit extends Schema.TaggedError<TriggerLimit>()(
  "TriggerLimit",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class SharedKeyRequired extends Schema.TaggedError<SharedKeyRequired>()(
  "SharedKeyRequired",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class AgentUnavailable extends Schema.TaggedError<AgentUnavailable>()(
  "AgentUnavailable",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class SharedListRoute extends Schema.TaggedError<SharedListRoute>()(
  "SharedListRoute",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class UnknownTimeZone extends Schema.TaggedError<UnknownTimeZone>()(
  "UnknownTimeZone",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class InvalidSchedule extends Schema.TaggedError<InvalidSchedule>()(
  "InvalidSchedule",
  { message: Schema.String }
) {}

export class RunOverlap extends Schema.TaggedError<RunOverlap>()("RunOverlap", {
  message: Schema.String,
  runId: Schema.optional(AgentRunId),
}) {}
