import { Schema } from "effect";

export const HealthResponseSchema = Schema.Struct({
  ok: Schema.Boolean,
});

export type HealthResponse = typeof HealthResponseSchema.Type;

export const DeepHealthResponseSchema = Schema.Struct({
  ok: Schema.Boolean,
  revision: Schema.String,
  database: Schema.Boolean,
  kms: Schema.Boolean,
});

export const ErrorResponseSchema = Schema.Struct({
  error: Schema.String,
});

export type ErrorResponse = typeof ErrorResponseSchema.Type;
