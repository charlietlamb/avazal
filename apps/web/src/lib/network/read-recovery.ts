import { Schema } from "effect";
import { toAppError } from "@/errors/app-error";
import { ApiError, apiErrorBody } from "@/lib/network/api";

const recoveryBody = apiErrorBody(
  Schema.Struct({
    _tag: Schema.optional(Schema.Unknown),
    code: Schema.optional(Schema.Unknown),
    reason: Schema.optional(Schema.Unknown),
    reconnect: Schema.optional(Schema.Unknown),
    retryAfterSeconds: Schema.optional(Schema.Unknown),
  })
);

const isRetryAfter = Schema.is(Schema.Finite.pipe(Schema.nonNegative()));
const LEGACY_SLACK_BUSY = /^Slack is busy\. Try again in (\d+)s$/;
const DEFAULT_COOLDOWN_MS = 60_000;
const MIN_COOLDOWN_MS = 1000;
const MAX_COOLDOWN_MS = 2_147_483_647;

export type ReadRecovery =
  | { readonly kind: "access" }
  | { readonly kind: "rate-limited"; readonly cooldownMs: number }
  | { readonly kind: "retryable" };

const ACCESS_TAGS = new Set([
  "Unauthorized",
  "Forbidden",
  "NotFound",
  "AccessPending",
  "NoOrganization",
  "FeatureOff",
  "ReconnectRequired",
]);

export const isReadAccessLost = (error: unknown): boolean => {
  if (ACCESS_TAGS.has(toAppError(error)._tag)) {
    return true;
  }
  if (!(error instanceof ApiError)) {
    return false;
  }
  if ([401, 403, 404].includes(error.status)) {
    return true;
  }
  const body = recoveryBody(error);
  return (
    body?.reconnect === true ||
    body?.code === "not_visible" ||
    (body?._tag === "ChatRejected" &&
      body.reason === "Slack can no longer see this")
  );
};

const rateLimitDelay = (error: unknown): number => {
  if (!(error instanceof ApiError) || isReadAccessLost(error)) {
    return 0;
  }
  const body = recoveryBody(error);
  const legacy =
    error.status === 422 &&
    body?._tag === "ChatRejected" &&
    typeof body.reason === "string"
      ? LEGACY_SLACK_BUSY.exec(body.reason)
      : null;
  const seconds = body?.retryAfterSeconds;
  const metadata = isRetryAfter(seconds);
  if (
    error.status !== 429 &&
    !(
      error.status === 422 &&
      body?._tag === "ChatRejected" &&
      (metadata || body.code === "rate_limited")
    ) &&
    !legacy
  ) {
    return 0;
  }
  const retrySeconds = metadata ? seconds : Number(legacy?.[1]);
  if (!Number.isFinite(retrySeconds)) {
    return DEFAULT_COOLDOWN_MS;
  }
  return Math.max(
    MIN_COOLDOWN_MS,
    Math.min(MAX_COOLDOWN_MS / 1000, retrySeconds) * 1000
  );
};

export const readRetryDelay = (error: unknown): number =>
  isReadAccessLost(error) ? 0 : rateLimitDelay(error) || MIN_COOLDOWN_MS;

export const readRecovery = (error: unknown): ReadRecovery => {
  if (isReadAccessLost(error)) {
    return { kind: "access" };
  }
  const cooldownMs = rateLimitDelay(error);
  return cooldownMs > 0
    ? { kind: "rate-limited", cooldownMs }
    : { kind: "retryable" };
};
