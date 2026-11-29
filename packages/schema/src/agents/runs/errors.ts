import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class RunNotFound extends Schema.TaggedError<RunNotFound>()(
  "RunNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class RunFinished extends Schema.TaggedError<RunFinished>()(
  "RunFinished",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class QuestionClosed extends Schema.TaggedError<QuestionClosed>()(
  "QuestionClosed",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class ConnectionNotFound extends Schema.TaggedError<ConnectionNotFound>()(
  "ConnectionNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class DeviceNotFound extends Schema.TaggedError<DeviceNotFound>()(
  "DeviceNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export const AgentFailure = Schema.Literal(
  "unauthorized",
  "rate_limited",
  "rejected",
  "unavailable"
);
export type AgentFailure = typeof AgentFailure.Type;

export class AgentRejected extends Schema.TaggedError<AgentRejected>()(
  "AgentRejected",
  { reason: AgentFailure, message: Schema.String },
  HttpApiSchema.annotations({ status: 502 })
) {}

export class OAuthUnsupported extends Schema.TaggedError<OAuthUnsupported>()(
  "OAuthUnsupported",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class KeyNotRecognised extends Schema.TaggedError<KeyNotRecognised>()(
  "KeyNotRecognised",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}
